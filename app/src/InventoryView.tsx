import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon';
import { Ico } from './WowIcon';
import ContextMenu, { type MenuItem } from './ContextMenu';
import { equipmentAttachment, itemAttachment } from './attachments';
import {
  DOLL_BOTTOM,
  DOLL_LEFT,
  DOLL_RIGHT,
  FALLBACK_ICON,
  averageIlvl,
  fold,
  groupItems,
  ringColor,
  sanitizeTooltip,
} from './gear';
import { qualityColor } from './wow';
import { startDrag } from './motion';
import { useLang, useT, type TKey } from './i18n';
import { Coins, agoDays } from './prices';
import type { Attachment, ContextSummary, EquipmentDetail, GearFields, ItemDetail, PriceFields } from './types';

// Vista de inventario: hoja de personaje y mochila a lo grande, con el chat a la izquierda.
// Al pasar por un objeto sale su tooltip del juego (de Wowhead).

interface Props {
  game: ContextSummary;
  attachedKeys: Set<string>;
  onAttach(a: Attachment, fromEl?: Element | null): void;
  onAttachNewChat(a: Attachment): void;
  /** Adjunta estos objetos y deja escrita la pregunta en el cuadro de texto. */
  onAsk(atts: Attachment[], text: string): void;
  /** Vuelve al panel normal. */
  onExit(): void;
  /** Cierra el panel del todo. */
  onClose(): void;
}

type Hover = { kind: 'bag'; item: ItemDetail; rect: DOMRect } | { kind: 'equip'; item: EquipmentDetail; rect: DOMRect };
type Filter = 'all' | 'gear' | string;

// Ancho de la hoja de personaje (se cambia con el divisor que la separa de la mochila; se recuerda).
const DOLL_W = { def: 304, min: 260 };
const MIN_BAGS = 300;

function readDollWidth(): number {
  try {
    const v = Number(localStorage.getItem('arky.dollW'));
    return v > 0 ? v : DOLL_W.def;
  } catch {
    return DOLL_W.def;
  }
}

function saveDollWidth(v: number) {
  try {
    localStorage.setItem('arky.dollW', String(Math.round(v)));
  } catch {
    // sin almacenamiento: no se recuerda
  }
}

export default function InventoryView({ game, attachedKeys, onAttach, onAttachNewChat, onAsk, onExit, onClose }: Props) {
  const t = useT();
  const lang = useLang();
  const details = game.details!;
  const equipment = details.equipment;
  const items = details.items;
  const character = game.character;
  const classFile = character?.classFile ?? '';
  const labels = game.stats?.labels ?? {};

  const [icons, setIcons] = useState<Record<string, string | null>>({});
  const [tips, setTips] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [hover, setHover] = useState<Hover | null>(null);
  const [dollW, setDollW] = useState(readDollWidth);
  const [resizing, setResizing] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  const startResize = (e: React.PointerEvent) => {
    const total = bodyRef.current?.getBoundingClientRect().width ?? 800;
    const start = dollW;
    let last = start;
    setResizing(true);
    setHover(null);
    startDrag(
      e,
      (dx) => setDollW((last = Math.max(DOLL_W.min, Math.min(start + dx, total - 36 - MIN_BAGS)))),
      () => {
        setResizing(false);
        saveDollWidth(last);
      },
    );
  };
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[]; title: string } | null>(null);

  // Iconos de todo lo que hay (con caché en disco en el proceso principal).
  useEffect(() => {
    const ids = [...items, ...equipment].map((x) => x.id).filter((id): id is number => !!id);
    const missing = ids.filter((id) => !(id in icons));
    if (!missing.length) return;
    let alive = true;
    window.arky.getItemIcons(missing).then((found) => {
      if (alive) setIcons((prev) => ({ ...prev, ...found }));
    });
    return () => {
      alive = false;
    };
  }, [items, equipment, icons]);

  const iconOf = (id: number | null) => (id && icons[id]) || FALLBACK_ICON;
  const hasGearData = equipment.some((e) => e.slotKey);
  const bySlot = useMemo(() => new Map(equipment.filter((e) => e.slotKey).map((e) => [e.slotKey!, e])), [equipment]);
  const avg = averageIlvl(equipment);

  // Tooltip del juego del objeto que estás mirando.
  useEffect(() => {
    const id = hover?.item.id;
    if (!id) return;
    const key = `${id}:${lang}`;
    if (key in tips) return;
    window.arky.getItemTooltip(id, lang).then((html) => {
      setTips((prev) => ({ ...prev, [key]: html ? sanitizeTooltip(html) : '' }));
    });
  }, [hover, lang, tips]);

  /* ---------- Acciones ---------- */
  const openMenu = (e: React.MouseEvent, a: Attachment) => {
    e.preventDefault();
    setHover(null);
    const el = e.currentTarget;
    const attached = attachedKeys.has(a.key);
    setMenu({
      x: e.clientX,
      y: e.clientY,
      title: a.label,
      items: [
        {
          label: attached ? t('panel.menuAttached') : t('panel.menuAsk'),
          hint: t('panel.menuAskHint'),
          icon: 'chat',
          disabled: attached,
          onSelect: () => onAttach(a, el),
        },
        { label: t('panel.menuAskNew'), hint: t('panel.menuAskNewHint'), icon: 'newchat', onSelect: () => onAttachNewChat(a) },
      ],
    });
  };

  /* ---------- Hoja de personaje ---------- */
  const dollSlot = (key: string) => {
    const e = bySlot.get(key);
    if (!e) {
      return <span key={key} className="dslot vacant" data-slot={key} data-tip={`${t(`inv.slots.${key}` as TKey)}\n${t('inv.emptySlot')}`} />;
    }
    const a = equipmentAttachment(t, e, e.id ? icons[e.id] : null);
    return (
      <button
        key={key}
        type="button"
        className={`dslot ${attachedKeys.has(a.key) ? 'attached' : ''}`}
        style={{ '--q': ringColor(e.quality) } as React.CSSProperties}
        aria-label={e.name}
        onClick={(ev) => onAttach(a, ev.currentTarget)}
        onContextMenu={(ev) => openMenu(ev, a)}
        onPointerEnter={(ev) => setHover({ kind: 'equip', item: e, rect: ev.currentTarget.getBoundingClientRect() })}
        onPointerLeave={() => setHover(null)}
      >
        <Ico name={iconOf(e.id)} px={40} />
        {e.ilvl ? <span className="il">{e.ilvl}</span> : null}
      </button>
    );
  };

  const stats = game.stats;
  const statRows: [string, string][] = [];
  if (stats) {
    stats.primary.forEach((v, i) => {
      if (v != null && stats.primaryNames[i]) statRows.push([stats.primaryNames[i], String(v)]);
    });
    if (stats.armor != null) statRows.push([t('inv.statArmor'), String(stats.armor)]);
    if (stats.attackPower) statRows.push([t('inv.statAP'), String(stats.attackPower)]);
    if (stats.rangedAttackPower && ['HUNTER', 'WARRIOR', 'ROGUE'].includes(classFile)) statRows.push([t('inv.statRAP'), String(stats.rangedAttackPower)]);
    if (stats.spellPower) statRows.push([t('inv.statSP'), String(stats.spellPower)]);
    if (stats.healing) statRows.push([t('inv.statHeal'), String(stats.healing)]);
    if (stats.crit) statRows.push([t('inv.statCrit'), `${stats.crit} %`]);
    if (stats.spellCrit) statRows.push([t('inv.statSpellCrit'), `${stats.spellCrit} %`]);
    if (stats.dodge) statRows.push([t('inv.statDodge'), `${stats.dodge} %`]);
    if (stats.health) statRows.push([t('inv.statHealth'), String(stats.health)]);
    if (stats.mana) statRows.push([t('inv.statMana'), String(stats.mana)]);
  }

  /* ---------- Mochila ---------- */
  const query = fold(search.trim());
  const matches = (it: ItemDetail) =>
    !query ||
    [it.name, it.type, it.subType, ...Object.keys(it.stats ?? {}).map((k) => labels[k] ?? k)].some((f) => fold(f || '').includes(query));
  const groups = groupItems(
    t,
    [...items].sort((x, y) => (y.quality ?? 0) - (x.quality ?? 0) || x.name.localeCompare(y.name)),
  );
  const visibleGroups = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((it) =>
        filter === 'all'
          ? true
          : filter === 'gear'
            ? Boolean(it.equipLoc)
            : filter === 'auction'
              ? Boolean(it.auctionGain)
              : g.key === filter,
      ),
    }))
    .filter((g) => g.items.length);

  // Lo que conviene vender en la subasta y no en la tienda (lo calcula la app con los precios de Auctionator).
  const toAuction = items.filter((it) => it.auctionGain);
  const auctionGainTotal = toAuction.reduce((sum, it) => sum + (it.auctionGain ?? 0), 0);

  let idx = 0;
  const bagSlot = (it: ItemDetail) => {
    const a = itemAttachment(t, it, it.id ? icons[it.id] : null);
    return (
      <button
        key={a.key}
        type="button"
        className={`slot ${matches(it) ? '' : 'dim'} ${attachedKeys.has(a.key) ? 'attached' : ''}`}
        style={{ '--q': ringColor(it.quality), '--d': idx++ } as React.CSSProperties}
        aria-label={it.auctionGain ? `${it.name} (${t('inv.sellMark')})` : it.name}
        onClick={(ev) => onAttach(a, ev.currentTarget)}
        onContextMenu={(ev) => openMenu(ev, a)}
        onPointerEnter={(ev) => setHover({ kind: 'bag', item: it, rect: ev.currentTarget.getBoundingClientRect() })}
        onPointerLeave={() => setHover(null)}
      >
        <Ico name={iconOf(it.id)} px={40} />
        {it.count > 1 ? <span className="n">{it.count}</span> : null}
        {it.auctionGain ? <i className="coin gold sell-mark" aria-hidden="true" /> : null}
      </button>
    );
  };

  const free = game.counts?.bagFree ?? 0;

  return (
    <div className="inv">
      <div className="p-head">
        <h2>
          {t('inv.title')}
          {avg != null ? (
            <span className="pc" data-tip={t('inv.avgIlvl')}>
              {avg}
            </span>
          ) : null}
        </h2>
        <button type="button" className="ib" aria-label={t('inv.exit')} data-tip={t('inv.exit')} onClick={onExit}>
          <Icon name="collapse" />
        </button>
        <button type="button" className="ib close-btn" aria-label={t('panel.close')} data-tip={t('common.close')} onClick={onClose}>
          <Icon name="x" />
        </button>
      </div>

      {!hasGearData ? <p className="panel-note inv-note">{t('inv.noGearData')}</p> : null}

      <div
        ref={bodyRef}
        className={`inv-body ${resizing ? 'resizing' : ''}`}
        style={{ '--doll-w': `${dollW}px` } as React.CSSProperties}
      >
        <section className="doll" aria-label={t('panel.equipment')}>
          <div className="doll-col">{DOLL_LEFT.map(dollSlot)}</div>
          <div className="doll-mid">
            <div className="doll-avg">
              <span className="doll-avg-n">{avg ?? '—'}</span>
              <span className="doll-avg-l">{t('inv.avgIlvl')}</span>
            </div>
            {statRows.length ? (
              <dl className="doll-stats">
                {statRows.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>
          <div className="doll-col">{DOLL_RIGHT.map(dollSlot)}</div>
          <div className="doll-bottom">{DOLL_BOTTOM.map(dollSlot)}</div>
        </section>

        <div
          className="isplit"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('panel.resize')}
          data-tip={t('panel.resizeTip')}
          onPointerDown={startResize}
          onDoubleClick={() => {
            setDollW(DOLL_W.def);
            saveDollWidth(DOLL_W.def);
          }}
        />

        <section className="bagv" aria-label={t('panel.items')}>
          <div className="bagv-tools">
            <label className="search">
              <Icon name="search" />
              <input
                type="search"
                value={search}
                placeholder={t('inv.search')}
                spellCheck={false}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && search) {
                    e.stopPropagation();
                    setSearch('');
                  }
                }}
              />
            </label>
            <button type="button" className="btn-secondary btn-small ask-bags" onClick={() => onAsk([], t('inv.askBagsText'))}>
              <Icon name="chat" />
              {t('inv.askBags')}
            </button>
            {toAuction.length ? (
              <button type="button" className="btn-secondary btn-small ask-bags" onClick={() => onAsk([], t('inv.askAuctionText'))}>
                <i className="coin gold" aria-hidden="true" />
                {t('inv.askAuction')}
              </button>
            ) : null}
          </div>
          <div className="chips inv-filters" role="radiogroup" aria-label={t('inv.title')}>
            {[
              { id: 'all', label: t('inv.filterAll'), n: items.length },
              { id: 'gear', label: t('inv.filterGear'), n: items.filter((it) => it.equipLoc).length },
              { id: 'auction', label: t('inv.filterAuction'), n: toAuction.length },
              ...groups.map((g) => ({ id: g.key, label: g.title, n: g.items.length })),
            ]
              .filter((f) => f.n > 0 || f.id === 'all')
              .map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="radio"
                  aria-checked={filter === f.id}
                  className={`chip ${filter === f.id ? 'on' : ''}`}
                  onClick={() => setFilter(f.id)}
                >
                  {f.label}
                  <span className="chip-n">{f.n}</span>
                </button>
              ))}
          </div>
          <div className="bagv-list">
            {filter === 'auction' && toAuction.length ? (
              <p className="sell-note">
                {t('inv.sellNoteBefore')} <Coins copper={auctionGainTotal} /> {t('inv.sellNoteAfter')}
              </p>
            ) : null}
            {visibleGroups.map((g) => (
              <div key={g.key}>
                <div className="grp static">
                  {g.title}
                  <span className="gc">{g.items.length}</span>
                </div>
                <div className="slots">{g.items.map(bagSlot)}</div>
              </div>
            ))}
            {filter === 'all' && !query && free ? (
              <div>
                <div className="grp static">
                  {t('panel.freeSlots')}
                  <span className="gc">{free}</span>
                </div>
                <div className="slots">
                  {Array.from({ length: free }, (_, i) => (
                    <span key={i} className="slot free" aria-hidden />
                  ))}
                </div>
              </div>
            ) : null}
            {!visibleGroups.length ? <div className="no-res">{t('panel.noMatches', { q: search.trim() || '—' })}</div> : null}
          </div>
        </section>
      </div>

      {hover ? (
        <ItemCard hover={hover} tips={tips} lang={lang} labels={labels} />
      ) : null}

      {menu ? <ContextMenu x={menu.x} y={menu.y} title={menu.title} items={menu.items} onClose={() => setMenu(null)} /> : null}
    </div>
  );
}

/* ---------- Tarjeta con el tooltip del juego ---------- */

function ItemCard({
  hover,
  tips,
  lang,
  labels,
}: {
  hover: Hover;
  tips: Record<string, string>;
  lang: string;
  labels: Record<string, string>;
}) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);

  // Al lado del objeto: a la izquierda si cabe (encima del chat), si no a la derecha; sin salirse por abajo.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = hover.rect;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    let x = r.left - w - 12;
    if (x < 8) x = Math.min(r.right + 12, window.innerWidth - w - 8);
    const y = Math.max(8, Math.min(r.top - 10, window.innerHeight - h - 8));
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    el.classList.add('on');
  }, [hover, tips]);

  const tipFor = (x: GearFields & { id: number | null; name: string; quality: number | null }) => {
    const html = x.id ? tips[`${x.id}:${lang}`] : '';
    if (html) return <div className="wtt" dangerouslySetInnerHTML={{ __html: html }} />;
    // Mientras llega (o sin internet): lo que sabe el addon.
    return (
      <div className="wtt">
        <b style={{ color: qualityColor(x.quality) ?? '#fff' }}>{x.name}</b>
        {x.ilvl ? <div className="q">{t('inv.ilvl', { n: x.ilvl })}</div> : null}
        {Object.entries(x.stats ?? {}).map(([k, v]) => (
          <div key={k}>
            {v > 0 ? '+' : ''}
            {v} {labels[k] ?? k}
          </div>
        ))}
        {x.reqLevel ? <div>{t('inv.reqLevel', { n: x.reqLevel })}</div> : null}
      </div>
    );
  };

  // Precio por unidad en la subasta (Auctionator) y lo que paga un vendedor.
  // Precio por unidad y, si hay varios en la mochila, lo que vale la pila entera en la subasta.
  const prices = (x: PriceFields & { count?: number }) => {
    if (!x.ah && !x.vendor) return null;
    const count = x.count ?? 1;
    const stale = x.ahDays != null && x.ahDays > 7;
    return (
      <div className="iprice">
        {x.ah ? (
          <div>
            <span className="k">{t('inv.ahPrice')}</span>
            <Coins copper={x.ah} />
            {x.ahDays != null ? <span className="age">{agoDays(t, x.ahDays)}</span> : null}
          </div>
        ) : null}
        {x.vendor ? (
          <div>
            <span className="k">{t('inv.vendorPrice')}</span>
            <Coins copper={x.vendor} />
          </div>
        ) : null}
        {x.ah && count > 1 ? (
          <div className="stack">
            <span className="k">{t('inv.stackPrice', { n: count })}</span>
            <Coins copper={x.ah * count} />
          </div>
        ) : null}
        {x.bound ? <div className="sell bound">{t('inv.boundNoAuction')}</div> : null}
        {x.auctionGain ? (
          <div className="sell">
            <span>
              {t('inv.sellBetter')} +<Coins copper={x.auctionGain} /> {t('inv.sellBetterAfter')}
            </span>
            {stale ? <span className="old">{t('inv.sellStale', { n: x.ahDays ?? 0 })}</span> : null}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div ref={ref} className="icard" role="tooltip">
      <div className="icol">
        <div className="icol-h">{hover.kind === 'bag' ? t('inv.thisItem') : t('inv.equipped')}</div>
        {tipFor(hover.item)}
        {prices(hover.item)}
      </div>
    </div>
  );
}
