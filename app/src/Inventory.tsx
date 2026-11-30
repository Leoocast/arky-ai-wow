import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Ico } from './WowIcon';
import { equipmentAttachment } from './attachments';
import { DOLL_BOTTOM, DOLL_LEFT, DOLL_RIGHT, FALLBACK_ICON, averageIlvl, ringColor, sanitizeTooltip } from './gear';
import { qualityColor } from './wow';
import { useLang, useT, type TKey } from './i18n';
import { Coins, agoDays } from './prices';
import type { Attachment, ContextSummary, EquipmentDetail, GearFields, ItemDetail, PriceFields } from './types';

// Panel de Equipo y de Objetos: la hoja de personaje y, al pasar por un objeto, su tooltip del juego
// (de Wowhead) con lo que vale en la subasta y en la tienda.

/** El objeto que estás mirando y dónde está (para poner su tooltip al lado). */
export type ItemHover = { kind: 'bag'; item: ItemDetail; rect: DOMRect } | { kind: 'equip'; item: EquipmentDetail; rect: DOMRect };

/**
 * Lo que hace cada ranura: clic adjunta, clic derecho abre el menú (los pone el panel). Con el número y el nombre
 * del objeto, el menú puede abrirlo en Wowhead y copiar el nombre.
 */
type SlotProps = (a: Attachment, of?: { id?: number | null; name?: string }) => {
  onClick(e: React.MouseEvent): void;
  onContextMenu(e: React.MouseEvent): void;
};

/* ---------- Hoja de personaje ---------- */

export function Doll({
  game,
  icons,
  attachedKeys,
  slotProps,
  onHover,
}: {
  game: ContextSummary;
  icons: Record<string, string | null>;
  attachedKeys: Set<string>;
  slotProps: SlotProps;
  onHover(h: ItemHover | null): void;
}) {
  const t = useT();
  const lang = useLang();
  const equipment = useMemo(() => game.details?.equipment ?? [], [game.details]);
  const bySlot = useMemo(() => new Map(equipment.filter((e) => e.slotKey).map((e) => [e.slotKey!, e])), [equipment]);
  const avg = averageIlvl(equipment);
  const classFile = game.character?.classFile ?? '';

  const slot = (key: string) => {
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
        {...slotProps(a, { id: e.id, name: e.name })}
        onPointerEnter={(ev) => onHover({ kind: 'equip', item: e, rect: ev.currentTarget.getBoundingClientRect() })}
        onPointerLeave={() => onHover(null)}
      >
        <Ico name={(e.id && icons[e.id]) || FALLBACK_ICON} px={40} />
        {e.ilvl ? <span className="il">{e.ilvl}</span> : null}
      </button>
    );
  };

  const stats = game.stats;
  const rows: [string, string][] = [];
  if (stats) {
    stats.primary.forEach((v, i) => {
      if (v != null && stats.primaryNames[i]) rows.push([stats.primaryNames[i], String(v)]);
    });
    if (stats.armor != null) rows.push([t('inv.statArmor'), String(stats.armor)]);
    if (stats.attackPower) rows.push([t('inv.statAP'), String(stats.attackPower)]);
    if (stats.rangedAttackPower && ['HUNTER', 'WARRIOR', 'ROGUE'].includes(classFile)) rows.push([t('inv.statRAP'), String(stats.rangedAttackPower)]);
    if (stats.spellPower) rows.push([t('inv.statSP'), String(stats.spellPower)]);
    if (stats.healing) rows.push([t('inv.statHeal'), String(stats.healing)]);
    if (stats.crit) rows.push([t('inv.statCrit'), `${stats.crit} %`]);
    if (stats.spellCrit) rows.push([t('inv.statSpellCrit'), `${stats.spellCrit} %`]);
    if (stats.dodge) rows.push([t('inv.statDodge'), `${stats.dodge} %`]);
    if (stats.health) rows.push([t('inv.statHealth'), String(stats.health)]);
    if (stats.mana) rows.push([t('inv.statMana'), String(stats.mana)]);
  }

  return (
    <section className="doll" aria-label={t('panel.equipment')}>
      <div className="doll-col">{DOLL_LEFT.map(slot)}</div>
      <div className="doll-mid">
        <div className="doll-avg">
          <span className="doll-avg-n">{avg != null ? avg.toLocaleString(lang === 'es' ? 'es-ES' : 'en-US') : '—'}</span>
          <span className="doll-avg-l">{t('inv.avgIlvl')}</span>
        </div>
        {rows.length ? (
          <dl className="doll-stats">
            {rows.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      <div className="doll-col">{DOLL_RIGHT.map(slot)}</div>
      {/* Las armas, justo debajo de las ranuras (no al fondo del panel) */}
      <div className="doll-bottom">{DOLL_BOTTOM.map(slot)}</div>
    </section>
  );
}

/* ---------- Tooltip del juego ---------- */

// Tooltips de Wowhead ya pedidos (por objeto e idioma), para no volver a pedirlos al pasar otra vez.
const tipCache = new Map<string, string>();

export function ItemCard({ hover, labels }: { hover: ItemHover; labels: Record<string, string> }) {
  const t = useT();
  const lang = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const id = hover.item.id;
  const key = `${id}:${lang}`;
  const [, setLoaded] = useState(0);

  useEffect(() => {
    if (!id || tipCache.has(key)) return;
    let alive = true;
    window.arky.getItemTooltip(id, lang).then((html) => {
      tipCache.set(key, html ? sanitizeTooltip(html) : '');
      if (alive) setLoaded((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [id, key, lang]);

  // Al lado del objeto: a la izquierda si cabe (encima del chat), si no a la derecha; sin salirse por abajo.
  const html = id ? tipCache.get(key) : '';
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
  }, [hover, html]);

  const tip = (x: GearFields & { name: string; quality: number | null }) => {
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

  // Precio por unidad en la subasta (Auctionator) y lo que paga un vendedor; si hay varios, la pila entera.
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
        {tip(hover.item)}
        {prices(hover.item)}
      </div>
    </div>
  );
}
