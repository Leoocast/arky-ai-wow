import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Ico } from './WowIcon';
import ContextMenu, { type MenuItem } from './ContextMenu';
import Seg from './Seg';
import { Doll, ItemCard, type ItemHover } from './Inventory';
import WayBlock, { CopyButton } from './WayButton';
import CenterNotice from './CenterNotice';
import { equipmentAttachment, itemAttachment, professionAttachment, questAttachment } from './attachments';
import { qualityColor } from './wow';
import { FALLBACK_ICON, fold, groupItems, ringColor } from './gear';
import { formatClock, useLang, useT, type T, type TKey } from './i18n';
import { HuellasDayNav, HuellasFreshBadge, HuellasPanel, huellasRailTip, useHuellasFresh } from './Huellas';
import Market from './Market';
import type { MapHere } from './TrailMap';
import { Coins, daysSince } from './prices';
import { toast } from './toast';
import type { Attachment, ContextSummary, ItemDetail, QuestDetail, RightPanel } from './types';

// Las versiones del juego con mapa en el Diario: las de OpenMap (WoW Forever y Retail). Las demás, solo la lista.
const MAP_GAMES = new Set(['WoW Forever', 'Retail']);

interface Props {
  game: ContextSummary | null;
  open: RightPanel;
  onToggle(panel: RightPanel): void;
  /** Adjunta al chat actual; `fromEl` es el elemento del panel (para la animación hasta el cuadro de texto). */
  onAttach(a: Attachment, fromEl?: Element | null): void;
  /** Abre un chat nuevo con este adjunto. */
  onAttachNewChat(a: Attachment): void;
  attachedKeys: Set<string>;
  /** Divisor con el chat: arrastrar cambia el ancho; doble clic lo devuelve al de siempre. */
  onResizeStart(e: React.PointerEvent<HTMLElement>): void;
  onResizeReset(): void;
  /** El addon no está en WoW (sin datos por eso, no porque falte sincronizar). */
  noAddon?: boolean;
  /**
   * Sin IA: en lugar de la barra derecha, pestañas bajo el personaje (Diario y Misiones) y el botón del Mercado; el
   * panel va a lo ancho, Misiones lleva la ficha de la elegida y el clic derecho no pregunta a la IA.
   */
  noAi?: boolean;
  /** Sin IA, cuando ninguna pestaña tiene nada que enseñar (sin addon, sin datos…): el aviso que va en su lugar. */
  notice?: React.ReactNode;
}

type PanelId = Exclude<RightPanel, ''>;

/** Sin IA solo hay estas pestañas (el Mercado va aparte, con su botón). */
const NOAI_TABS: PanelId[] = ['huellas', 'quests'];

/** Wowhead de WoW Forever: las páginas de misiones (quest=…) y objetos (item=…). */
const WOWHEAD = 'https://www.wowhead.com/forever/';

/** Abre una página de Wowhead en el navegador, por el sistema de siempre (pregunta antes, external-links.cjs). */
const openWowhead = (path: string) => void window.arky.openLinkBeside(`${WOWHEAD}${path}`);

/** Lo que el menú necesita saber de lo pulsado, aparte de su adjunto: el /way de entrega, el número y el nombre. */
interface PickInfo {
  /** Comando /way del punto de entrega (solo misiones). null = misión sin dato de entrega. */
  way?: string | null;
  /** Número de la misión o del objeto (para Wowhead). */
  id?: number | null;
  /** Nombre tal cual (la etiqueta del adjunto puede llevar «x3» detrás). */
  name?: string;
}

// El Diario, el primero (y el que sale abierto por defecto: DEFAULT_SETTINGS.rightPanel en electron/main.cjs).
const PANELS: { id: PanelId; icon: string }[] = [
  { id: 'huellas', icon: 'ability_tracking' },
  { id: 'quests', icon: 'inv_misc_note_01' },
  { id: 'items', icon: 'inv_misc_bag_08' },
  { id: 'equipment', icon: 'inv_chest_chain_05' },
  { id: 'professions', icon: 'inv_pick_02' },
];

// Equipo (la hoja de personaje) y el Diario no tienen buscador.
const SEARCH_PLACEHOLDER: Partial<Record<PanelId, TKey>> = {
  quests: 'panel.searchQuests',
  items: 'panel.searchItems',
  professions: 'panel.searchProfessions',
};

/** Filtros de la mochila: todo, lo equipable, lo que conviene subastar o un grupo (clave de groupItems). */
type BagFilter = 'all' | 'gear' | 'auction' | string;

// Preferencias de vista guardadas en este PC (si el almacenamiento falla, se usa el valor por defecto).
function readPref(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

function writePref(key: string, value: boolean) {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // sin almacenamiento: no se recuerda
  }
}

// Color de dificultad de una misión según tu nivel (como el registro de misiones de WoW).
function questColor(questLevel: number | null, playerLevel: number): string {
  if (!questLevel || !playerLevel) return '#ffd100';
  const diff = questLevel - playerLevel;
  if (diff >= 5) return '#ff3b3b'; // muy difícil
  if (diff >= 3) return '#ff8040'; // difícil
  if (diff >= -2) return '#ffd100'; // a tu nivel
  const greenRange = playerLevel < 10 ? 5 : Math.min(9, 5 + Math.floor(playerLevel / 10));
  if (-diff <= greenRange) return '#40c040'; // fácil
  return '#9d9d9d'; // trivial (gris)
}

/** Rango de una profesión según su máximo (75 Aprendiz, 150 Oficial…). */
function rankName(t: T, max: number): string {
  const steps = [75, 150, 225, 300, 375];
  const step = steps.find((s) => max <= s);
  return step ? t(`panel.rank${step}` as TKey) : '';
}

/** "Cuerno de raptor: 3/5" → 60 (porcentaje), o null si el objetivo no lleva cuenta. */
function objectivePct(text: string): number | null {
  const m = /(\d+)\s*\/\s*(\d+)\s*$/.exec(text);
  if (!m) return null;
  const need = Number(m[2]);
  return need ? Math.min(100, Math.round((Number(m[1]) / need) * 100)) : null;
}

interface MenuState extends PickInfo {
  x: number;
  y: number;
  attachment: Attachment;
  el: Element | null;
}

/** Copia un nombre (de misión u objeto) y lo dice abajo; el de un objeto, para pegarlo en la subasta del juego. */
async function copyName(t: T, name: string, forAuction: boolean) {
  try {
    await navigator.clipboard.writeText(name);
    toast(forAuction ? t('panel.nameCopiedAuction') : t('way.copied').replace(/^✓\s*/, ''), { code: name });
  } catch {
    toast(t('way.failed'), { ok: false });
  }
}

/** Barra derecha (Diario, Misiones, Objetos, Equipo, Profesiones) y el panel que se desliza con su lista. */
export default function GamePanel({
  game,
  open,
  onToggle,
  onAttach,
  onAttachNewChat,
  attachedKeys,
  onResizeStart,
  onResizeReset,
  noAddon,
  noAi = false,
  notice = null,
}: Props) {
  const t = useT();
  const lang = useLang();
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [icons, setIcons] = useState<Record<string, string | null>>({});
  const [search, setSearch] = useState('');
  const [bagFilter, setBagFilter] = useState<BagFilter>('all');
  // Objeto bajo el ratón en Objetos o Equipo: su tooltip del juego.
  const [hover, setHover] = useState<ItemHover | null>(null);
  // Misiones: lista por zonas por defecto; "Rutas" las agrupa por punto de entrega.
  const [questRoutes, setQuestRoutes] = useState(() => readPref('arky.questRoutes', false));
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // Esqueleto de carga la primera vez que se abre cada panel (solo en ese panel).
  const [loadingId, setLoadingId] = useState<PanelId | null>(null);
  const seen = useRef(new Set<string>());
  // El contenido se mantiene mientras el panel se cierra.
  const [shown, setShown] = useState<PanelId | null>(open || null);
  const railRef = useRef<HTMLElement>(null);
  const indRef = useRef<HTMLSpanElement>(null);
  // Mercado: no es un panel, se abre en grande encima de todo (Market.tsx). «Buscar en el Mercado» lo abre con un
  // nombre buscado (n cambia en cada búsqueda, aunque se busque lo mismo).
  const [marketOpen, setMarketOpen] = useState(false);
  const [marketSearch, setMarketSearch] = useState<{ q: string; n: number } | null>(null);
  // Sin IA: la misión de la ficha (la clave de su adjunto). Sin elegir, la primera de la lista.
  const [questSel, setQuestSel] = useState<string | null>(null);

  useEffect(() => {
    setSearch('');
    setHover(null);
    if (!open) return;
    setShown(open);
    if (seen.current.has(open)) return;
    seen.current.add(open);
    setLoadingId(open);
    // Sin cancelar al cambiar de panel: si se cancelara, el esqueleto se quedaría para siempre.
    setTimeout(() => setLoadingId((id) => (id === open ? null : id)), 420);
  }, [open]);
  const loading = loadingId !== null && loadingId === shown;

  // Indicador del botón activo en la barra.
  useLayoutEffect(() => {
    const ind = indRef.current;
    const btn = railRef.current?.querySelector<HTMLElement>(`[data-id="${open}"]`);
    if (!ind) return;
    if (!btn) {
      ind.style.opacity = '0';
      return;
    }
    ind.style.opacity = '1';
    ind.style.transform = `translateY(${btn.offsetTop + btn.offsetHeight / 2 - 15}px)`;
  }, [open]);

  const details = game?.details;
  const counts = game?.counts;
  const character = game?.character;
  const playerLevel = Number(character?.level) || 0;

  // Dónde está el personaje ahora: su marca en el mapa del Diario y el botón para centrarlo.
  const who = character?.name || t('huellas.map.yourChar');
  const place = character?.subzone || character?.zone || '';
  const clockNow = formatClock(lang, game?.updatedAt);
  const here: MapHere | null = character?.world
    ? {
        x: character.world[0],
        y: character.world[1],
        tip: {
          title: t('huellas.map.here', { name: who }),
          text: place ? t('huellas.map.hereWhen', { place, time: clockNow }) : t('huellas.map.hereAt', { time: clockNow }),
        },
        label: t('huellas.map.center', { name: who }),
      }
    : null;

  // Iconos de los objetos (de Wowhead, con caché en disco en el proceso principal).
  useEffect(() => {
    if (!details || (open !== 'items' && open !== 'equipment')) return;
    const ids = [...details.items, ...details.equipment].map((x) => x.id).filter((id): id is number => !!id);
    const missing = ids.filter((id) => !(id in icons));
    if (!missing.length) return;
    let cancelled = false;
    window.arky.getItemIcons(missing).then((found) => {
      if (!cancelled) setIcons((prev) => ({ ...prev, ...found }));
    });
    return () => {
      cancelled = true;
    };
  }, [details, open, icons]);

  // Huellas: el día elegido (por defecto, el último) y lo nuevo de la última sincronización.
  const huellas = game?.huellas ?? null;
  const hDays = huellas?.days ?? [];
  const [hDate, setHDate] = useState<string | null>(null);
  const hDay = hDays.find((d) => d.date === hDate) ?? hDays[hDays.length - 1] ?? null;
  const huellasOpen = open === 'huellas';
  const { fresh: hFresh, unseen: hUnseen } = useHuellasFresh(
    game?.charKey || `${character?.name ?? '?'}-${character?.realm ?? ''}`,
    huellas,
    game?.updatedAt ?? 0,
    huellasOpen,
  );
  // Al llegar un día nuevo se enseña ese (si estabas en el último).
  const lastDate = hDays[hDays.length - 1]?.date ?? null;
  const prevLast = useRef(lastDate);
  useEffect(() => {
    if (lastDate && prevLast.current !== lastDate) {
      if (!hDate || hDate === prevLast.current) setHDate(lastDate);
      prevLast.current = lastDate;
    }
  }, [lastDate, hDate]);

  const bagUsed = counts ? counts.bagSlots - counts.bagFree : 0;
  const railCount: Record<PanelId, string> = {
    quests: counts ? String(counts.quests) : '',
    items: counts ? String(bagUsed) : '',
    equipment: counts ? String(counts.equipment) : '',
    professions: game?.professions?.length ? String(game.professions.length) : '',
    huellas: '',
  };
  const bagsAlmostFull = counts ? counts.bagSlots > 0 && counts.bagFree / counts.bagSlots < 0.2 : false;
  const railTip: Record<PanelId, string> = {
    quests: counts ? t('panel.railQuests', { quests: counts.quests, ready: counts.questsReady }) : t('panel.quests'),
    items: counts
      ? t('panel.railItems', { items: counts.bagItems, free: counts.bagFree, slots: counts.bagSlots })
      : t('panel.items'),
    equipment: counts ? t('panel.railEquipment', { count: counts.equipment, low: counts.equipmentLow }) : t('panel.equipment'),
    professions: game?.professions?.length
      ? t('panel.railProfessions', { list: game.professions.map((p) => `${p.name} ${p.rank}`).join(', ') })
      : t('panel.professions'),
    huellas: huellasRailTip(t, huellas, lang, hFresh),
  };
  // Mercado: cuántos precios hay, de cuándo, y el número del botón: lo de tus bolsas que vale más en la subasta.
  const market = game?.market ?? null;
  const marketGain = (details?.items ?? []).filter((it) => it.auctionGain).length;
  const marketDays = market?.lastAt ? daysSince(market.lastAt) : null;
  const marketTip = market
    ? t('market.railTip', {
        n: market.total.toLocaleString(lang === 'es' ? 'es-ES' : 'en-US'),
        day: marketDays === 0 ? t('market.today') : marketDays === 1 ? t('market.yesterday') : t('time.days', { n: marketDays ?? 0 }),
      })
    : t('market.railNone');

  const attach = (a: Attachment, el: Element | null) => {
    if (attachedKeys.has(a.key)) {
      toast(t('panel.attached'), { ms: 1400 });
      return;
    }
    onAttach(a, el);
  };

  // Props comunes de lo que se puede adjuntar: clic adjunta, clic derecho abre el menú.
  const pick = (a: Attachment, info: PickInfo = {}) => ({
    onClick: (e: React.MouseEvent) => attach(a, e.currentTarget),
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      setHover(null);
      setMenu({ x: e.clientX, y: e.clientY, attachment: a, el: e.currentTarget, ...info });
    },
  });

  const query = fold(search.trim());
  const matches = (fields: (string | null | undefined)[]) => !query || fields.some((f) => fold(f || '').includes(query));

  /* ---------- Misiones ---------- */
  // Sin IA, la misión de la ficha: la elegida o, si no está en la lista (o no se eligió), la primera.
  let questShown: QuestDetail | null = null;
  const qRow = (q: QuestDetail, small = false) => {
    const a = questAttachment(t, q);
    const color = questColor(q.level, playerLevel);
    const attached = attachedKeys.has(a.key);
    const props = pick(a, { way: q.turnIn?.way || null, id: q.id, name: q.title });
    return (
      <button
        key={a.key}
        type="button"
        className={`qrow ${small ? 'small' : ''} ${attached && !noAi ? 'attached' : ''} ${noAi && questShown === q ? 'sel' : ''}`}
        aria-current={noAi && questShown === q ? 'true' : undefined}
        data-tip={noAi ? t('panel.clickTipNoAi') : attached ? t('panel.attached') : t('panel.clickTip')}
        {...props}
        // Sin IA no hay chat al que adjuntar: el clic elige la misión de la ficha.
        onClick={noAi ? () => setQuestSel(a.key) : props.onClick}
      >
        {q.complete ? (
          <span className="qstat ready" aria-label={t('panel.questReady')}>
            ?
          </span>
        ) : q.failed ? (
          <span className="qstat failed" aria-label={t('panel.failedTag')}>
            <Icon name="x" />
          </span>
        ) : (
          // En curso: la bola de bronce con tres puntos del registro de misiones de WoW.
          <span className="qstat progress" aria-label={t('panel.questInProgress')}>
            <i />
            <i />
            <i />
          </span>
        )}
        <span className="qname" style={{ color }}>
          {q.title}
        </span>
        <span className="qlvl" style={{ color }}>
          {q.level ?? '?'}
          {q.group ? '+' : ''}
        </span>
        {small ? null : (
          <span className="qsubs">
            {q.complete ? (
              <span className="qsub">
                <span className="tag-ready">{t('panel.questReady')}</span>
              </span>
            ) : q.failed ? (
              <span className="qsub">
                <span className="tag-failed">{t('panel.failedTag')}</span>
              </span>
            ) : (
              q.objectives.map((o, i) => {
                const pct = objectivePct(o.text);
                return (
                  <span key={i} className={`qsub ${o.done ? 'done' : ''}`}>
                    <span>{o.text}</span>
                    {pct != null ? (
                      <span className="qbar">
                        <i style={{ '--p': `${pct}%` } as React.CSSProperties} />
                      </span>
                    ) : null}
                  </span>
                );
              })
            )}
          </span>
        )}
      </button>
    );
  };

  /** Las misiones por zonas: tu zona primero; dentro de cada zona, lo listo para entregar arriba. */
  const questZones = (quests: QuestDetail[]): [string, QuestDetail[]][] => {
    const zones = new Map<string, QuestDetail[]>();
    for (const q of quests) {
      const z = q.zone || t('panel.otherGroup');
      zones.set(z, [...(zones.get(z) ?? []), q]);
    }
    const order = [...zones.keys()].sort((a, b) => Number(b === character?.zone) - Number(a === character?.zone));
    return order.map((z) => [z, [...zones.get(z)!].sort((a, b) => Number(b.complete) - Number(a.complete))]);
  };

  const questsSimple = (zones: [string, QuestDetail[]][]) => {
    return zones.map(([z, list]) => {
      const c = Boolean(collapsed[z]) && !query;
      return (
        <div key={z} className="grp-wrap">
          <button
            type="button"
            className="grp"
            aria-expanded={!c}
            onClick={() => setCollapsed((prev) => ({ ...prev, [z]: !prev[z] }))}
          >
            <Icon name="chev" />
            {z}
            <span className="gc">{list.length}</span>
          </button>
          <div className={`grp-items ${c ? 'collapsed' : ''}`}>
            <div>{list.map((q) => qRow(q))}</div>
          </div>
        </div>
      );
    });
  };

  type Stop = { turnIn: QuestDetail['turnIn']; quests: QuestDetail[] };

  /** Las paradas de entrega: primero las de tu zona (las más cercanas antes), luego otras zonas y al final lo que no tiene dato. */
  const questStops = (quests: QuestDetail[]): Stop[] => {
    const stops = new Map<string, Stop>();
    for (const q of quests) {
      const key = q.turnIn ? `${q.turnIn.name}|${q.turnIn.zone}` : '—';
      const s = stops.get(key) ?? { turnIn: q.turnIn, quests: [] };
      s.quests.push(q);
      stops.set(key, s);
    }
    const px = character?.x ?? null;
    const py = character?.y ?? null;
    const rank = (s: Stop) => {
      const ti = s.turnIn;
      if (!ti) return 1e7;
      if (ti.zone !== character?.zone || ti.x == null || ti.y == null || px == null || py == null) return 1e6;
      return Math.hypot(ti.x - px, ti.y - py);
    };
    return [...stops.values()].sort((a, b) => rank(a) - rank(b));
  };

  const questsRoutes = (ordered: Stop[]) => {
    let n = 0;
    return ordered.map((s) => {
      const ti = s.turnIn;
      if (ti) n++;
      const sameZone = ti && ti.zone === character?.zone;
      return (
        <div key={ti ? `${ti.name}|${ti.zone}` : 'none'} className="stop">
          {ti ? (
            <div className="stop-h">
              <span className="stop-n">{n}</span>
              <span className="stop-npc" data-tip={t('panel.turnInSource')}>
                {ti.name}
                {ti.sub ? <span className="stop-sub"> &lt;{ti.sub}&gt;</span> : null}
              </span>
              {ti.way ? <CopyButton text={ti.way} tip={t('panel.copyWay')} /> : <span />}
              <span className="stop-loc">
                {ti.zone ? (
                  <span className="b">
                    <Icon name="pin" />
                    {ti.zone}
                  </span>
                ) : null}
                {ti.x != null ? (
                  <span className="b mono">
                    {ti.x}, {ti.y}
                  </span>
                ) : null}
                {ti.zone && !sameZone ? <span className="b">{t('panel.otherZone')}</span> : null}
              </span>
            </div>
          ) : (
            <div className="stop-h">
              <span className="stop-n none">?</span>
              <span className="stop-npc muted">{t('panel.noTurnIn')}</span>
              <span />
              <span className="stop-loc">{noAi ? null : <span className="b">{t('panel.askArky')}</span>}</span>
            </div>
          )}
          <div className="stop-q">{s.quests.map((q) => qRow(q, true))}</div>
        </div>
      );
    });
  };

  /* ---------- Contenido del panel ---------- */
  const noMatches = <div className="no-res">{t('panel.noMatches', { q: search.trim() })}</div>;
  let body: React.ReactNode = null;
  let headCount = '';
  // Objetos: los filtros que van debajo del buscador (solo los que tienen algo) y el que está puesto.
  let bagChips: { id: BagFilter; label: string; n: number }[] = [];
  let activeBagFilter: BagFilter = 'all';

  if (shown === 'huellas') {
    body = (
      <HuellasPanel
        h={huellas}
        day={hDay}
        fresh={hFresh}
        noAddon={noAddon}
        faction={character?.faction}
        name={character?.name}
        otherGame={game?.game && !MAP_GAMES.has(game.game) ? game.game : ''}
        here={here}
      />
    );
  } else if (shown && shown !== 'professions' && !details) {
    body = <div className="no-res">{t(noAddon ? 'panel.noAddon' : 'panel.noData')}</div>;
  } else if (shown === 'quests' && details) {
    headCount = String(details.quests.length);
    const quests = details.quests.filter((q) =>
      matches([q.title, q.zone, q.turnIn?.name, q.turnIn?.zone, ...q.objectives.map((o) => o.text)]),
    );
    const zones = questRoutes ? [] : questZones(quests);
    const stops = questRoutes ? questStops(quests) : [];
    // La de la ficha: la elegida si sigue en la lista; si no, la primera tal como se ve.
    questShown = quests.find((q) => questAttachment(t, q).key === questSel) ?? (questRoutes ? stops[0]?.quests[0] : zones[0]?.[1][0]) ?? null;
    body = quests.length ? (questRoutes ? questsRoutes(stops) : questsSimple(zones)) : query ? noMatches : null;
  } else if (shown === 'items' && details) {
    headCount = counts ? `${bagUsed}/${counts.bagSlots}` : '';
    const all = [...details.items].sort((x, y) => (y.quality ?? 0) - (x.quality ?? 0) || x.name.localeCompare(y.name));
    const groups = groupItems(t, all);
    // Lo que conviene vender en la subasta y no en la tienda (lo calcula la app con los precios de Auctionator).
    const toAuction = all.filter((it) => it.auctionGain);
    bagChips = [
      { id: 'all', label: t('inv.filterAll'), n: all.length },
      { id: 'gear', label: t('inv.filterGear'), n: all.filter((it) => it.equipLoc).length },
      { id: 'auction', label: t('inv.filterAuction'), n: toAuction.length },
      ...groups.map((g) => ({ id: g.key, label: g.title, n: g.items.length })),
    ].filter((f) => f.n > 0 || f.id === 'all');
    // Si el grupo elegido se ha quedado vacío (vendiste lo que había), vuelve a «Todo».
    const filter = bagChips.some((f) => f.id === bagFilter) ? bagFilter : 'all';
    activeBagFilter = filter;
    const keep = (it: ItemDetail, group: string) =>
      filter === 'all' || (filter === 'gear' ? Boolean(it.equipLoc) : filter === 'auction' ? Boolean(it.auctionGain) : group === filter);
    const shownGroups = groups
      .map((g) => ({ ...g, items: g.items.filter((it) => keep(it, g.key) && matches([it.name, it.type, it.subType])) }))
      .filter((g) => g.items.length);
    const whole = !query && filter === 'all';
    const free = whole && counts ? counts.bagFree : 0;
    let idx = 0;
    const slot = (it: ItemDetail) => {
      const a = itemAttachment(t, it, it.id ? icons[it.id] : null);
      return (
        <button
          key={a.key}
          type="button"
          className={`slot ${attachedKeys.has(a.key) ? 'attached' : ''}`}
          style={{ '--q': ringColor(it.quality), '--d': idx++ } as React.CSSProperties}
          aria-label={it.auctionGain ? `${it.name} (${t('inv.sellMark')})` : it.name}
          {...pick(a, { id: it.id, name: it.name })}
          onPointerEnter={(ev) => setHover({ kind: 'bag', item: it, rect: ev.currentTarget.getBoundingClientRect() })}
          onPointerLeave={() => setHover(null)}
        >
          <Ico name={(it.id && icons[it.id]) || FALLBACK_ICON} px={40} />
          {it.count > 1 ? <span className="n">{it.count}</span> : null}
          {it.auctionGain ? <i className="coin gold sell-mark" aria-hidden="true" /> : null}
        </button>
      );
    };
    body = shownGroups.length ? (
      <>
        {filter === 'auction' ? (
          <p className="sell-note">
            {t('inv.sellNoteBefore')} <Coins copper={toAuction.reduce((sum, it) => sum + (it.auctionGain ?? 0), 0)} /> {t('inv.sellNoteAfter')}
          </p>
        ) : null}
        {whole && counts ? (
          <div className="bag-meter">
            <div className="bm-top">
              <span>{t('panel.bagUsed')}</span>
              <b>
                {bagUsed} / {counts.bagSlots}
              </b>
            </div>
            <div className="bm-bar">
              <i style={{ width: `${counts.bagSlots ? (bagUsed / counts.bagSlots) * 100 : 0}%` }} />
            </div>
          </div>
        ) : null}
        {!details.items.some((it) => it.type || it.classId != null) ? (
          <p className="panel-note">{t('panel.groupNeedsAddon')}</p>
        ) : null}
        {shownGroups.map((g) => (
          <div key={g.key}>
            <div className="grp static bag-grp">
              {g.title}
              <span className="gc">{g.items.length}</span>
            </div>
            <div className="slots">{g.items.map(slot)}</div>
          </div>
        ))}
        {free ? (
          <div>
            <div className="grp static bag-grp">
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
      </>
    ) : query ? (
      noMatches
    ) : null;
  } else if (shown === 'equipment' && details && game) {
    headCount = String(details.equipment.length);
    // La hoja de personaje necesita la ranura de cada pieza (addon 0.1.5); con uno anterior, la lista de siempre.
    const hasSlots = !details.equipment.length || details.equipment.some((e) => e.slotKey);
    body = hasSlots ? (
      <Doll game={game} icons={icons} attachedKeys={attachedKeys} slotProps={pick} onHover={setHover} />
    ) : (
      <>
        <p className="panel-note">{t('inv.noGearData')}</p>
        {details.equipment.map((e) => {
          const a = equipmentAttachment(t, e, e.id ? icons[e.id] : null);
          const attached = attachedKeys.has(a.key);
          return (
            <button
              key={a.key}
              type="button"
              className={`eq ${attached ? 'attached' : ''}`}
              style={{ '--q': qualityColor(e.quality) ?? 'var(--text)', '--ring': ringColor(e.quality) } as React.CSSProperties}
              data-tip={attached ? t('panel.attached') : t('panel.clickTip')}
              {...pick(a, { id: e.id, name: e.name })}
            >
              <Ico name={(e.id && icons[e.id]) || FALLBACK_ICON} px={36} />
              <span className="eq-slot">{e.slot}</span>
              <span className="eq-name">{e.name}</span>
            </button>
          );
        })}
      </>
    );
  } else if (shown === 'professions') {
    const profs = (game?.professions ?? []).filter((p) => matches([p.name]));
    headCount = String(game?.professions?.length ?? 0);
    body = profs.length ? (
      profs.map((p, i) => {
        const a = professionAttachment(t, p);
        const pct = Math.min(100, (p.rank / Math.max(1, p.max)) * 100);
        return (
          <button
            key={a.key}
            type="button"
            className={`prof ${attachedKeys.has(a.key) ? 'attached' : ''}`}
            data-tip={attachedKeys.has(a.key) ? t('panel.attached') : t('panel.clickTip')}
            {...pick(a)}
          >
            <Ico name={p.icon} px={36} />
            <span className="prof-top">
              <b>{p.name}</b>
              <span className="rank">{rankName(t, p.max)}</span>
              <span className="val">
                {p.rank}/{p.max}
              </span>
            </span>
            <span className="pbar" role="progressbar" aria-label={p.name} aria-valuenow={p.rank} aria-valuemax={p.max}>
              <i style={{ '--p': `${pct}%`, '--d': i } as React.CSSProperties} />
            </span>
          </button>
        );
      })
    ) : query ? (
      noMatches
    ) : (
      <div className="no-res">{t('panel.noProfessions')}</div>
    );
  }

  /** «Buscar en el Mercado»: lo abre en grande con el nombre buscado. */
  const findInMarket = (name: string) => {
    setMarketSearch((s) => ({ q: name, n: (s?.n ?? 0) + 1 }));
    setMarketOpen(true);
  };

  /**
   * El clic derecho. Con IA: preguntar (en este chat o en uno nuevo) y, tras una raya, lo que no necesita la IA.
   * Sin IA, solo eso: en misiones, el /way de entrega, Wowhead y copiar el nombre; en objetos, el Mercado, Wowhead y
   * copiar el nombre (para pegarlo en el buscador de la subasta).
   */
  const menuItems = (m: MenuState): MenuItem[] => {
    const kind = m.attachment.kind;
    const name = m.name || m.attachment.label;
    const tools: MenuItem[] = [];
    if (kind === 'quest') {
      tools.push(
        {
          label: t('panel.menuCopyWay'),
          hint: m.way ? t('panel.menuCopyWayHint') : t('panel.menuCopyWayMissing'),
          icon: 'pin',
          disabled: !m.way,
          onSelect: async () => {
            if (!m.way) return;
            const ok = await window.arky.copyWay(m.way);
            if (ok) toast(t('way.copied').replace(/^✓\s*/, ''), { code: m.way });
            else toast(t('panel.copyFailed'), { ok: false });
          },
        },
        {
          label: t('panel.openWowhead'),
          hint: t('panel.menuWowheadQuest'),
          icon: 'external',
          disabled: !m.id,
          onSelect: () => m.id && openWowhead(`quest=${m.id}`),
        },
        { label: t('panel.copyName'), hint: t('panel.menuCopyNameQuest'), icon: 'copy', onSelect: () => void copyName(t, name, false) },
      );
    } else if (kind === 'item' || kind === 'equipment') {
      tools.push(
        { label: t('panel.menuFindMarket'), hint: t('panel.menuFindMarketHint'), icon: 'search', onSelect: () => findInMarket(name) },
        {
          label: t('panel.openWowhead'),
          hint: t('panel.menuWowheadItem'),
          icon: 'external',
          disabled: !m.id,
          onSelect: () => m.id && openWowhead(`item=${m.id}`),
        },
        { label: t('panel.copyName'), hint: t('panel.menuCopyNameItem'), icon: 'copy', onSelect: () => void copyName(t, name, true) },
      );
    }
    if (noAi) return tools;
    const attached = attachedKeys.has(m.attachment.key);
    return [
      {
        label: attached ? t('panel.menuAttached') : t('panel.menuAsk'),
        hint: t('panel.menuAskHint'),
        icon: 'chat',
        disabled: attached,
        onSelect: () => onAttach(m.attachment, m.el),
      },
      {
        label: t('panel.menuAskNew'),
        hint: t('panel.menuAskNewHint'),
        icon: 'newchat',
        onSelect: () => onAttachNewChat(m.attachment),
      },
      ...tools.map((it, i) => (i === 0 ? { ...it, separator: true } : it)),
    ];
  };
  const shownMenu = menu ? menuItems(menu) : [];
  // Sin IA, la ficha de la misión elegida al lado de la lista (con datos y sin el esqueleto de carga).
  const questCard = noAi && shown === 'quests' && details && !loading && questShown ? questShown : null;
  // Sin IA, lo que va en lugar del contenido cuando la pestaña no tiene nada que enseñar: el aviso de App (para todas)
  // o, en el Diario, que aún está vacío.
  const centerNotice = !noAi
    ? null
    : (notice ??
      (shown === 'huellas' && huellas && !hDays.length ? <CenterNotice title={t('huellas.emptyTitle')} text={t('huellas.emptyText')} /> : null));
  const marketTipLines = [marketTip, marketGain ? t('market.railGain', { n: marketGain }) : ''];

  return (
    <>
      {/* Sin IA: pestañas de carpeta bajo el personaje y, aparte, el botón que abre el Mercado en grande */}
      {noAi ? (
        <nav className="ptabs" role="tablist" aria-label={t('panel.tabs')}>
          {NOAI_TABS.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              className="ptab"
              aria-selected={open === id}
              data-tip={railTip[id]}
              onClick={() => onToggle(id)}
            >
              <Ico name={PANELS.find((p) => p.id === id)!.icon} px={22} />
              {t(`panel.${id}` as TKey)}
              {railCount[id] ? <span className="ptab-n">{railCount[id]}</span> : null}
            </button>
          ))}
          <span className="ptabs-sep" aria-hidden />
          <button
            type="button"
            className="ptab-market"
            aria-haspopup="dialog"
            data-tip={[...marketTipLines, t('market.tabOpen')].filter(Boolean).join('\n')}
            onClick={() => setMarketOpen(true)}
          >
            <Ico name="inv_misc_coin_02" px={22} />
            {t('market.title')}
            {marketGain ? <span className="ptab-n">{marketGain}</span> : null}
            <Icon name="expand" />
          </button>
        </nav>
      ) : null}

      <aside
        // Sin IA va a lo ancho, debajo de las pestañas (wide: sin el marco del registro de misiones del tema Juego)
        className={`panel ${open ? 'open' : ''} ${noAi ? 'wide' : ''}`}
        role={noAi ? 'tabpanel' : undefined}
        aria-label={shown ? t(`panel.${shown}` as TKey) : undefined}
        aria-hidden={!open}
      >
        {open && !noAi ? (
          <div
            className="splitter"
            role="separator"
            aria-orientation="vertical"
            aria-label={t('panel.resize')}
            data-tip={t('panel.resizeTip')}
            onPointerDown={onResizeStart}
            onDoubleClick={onResizeReset}
          />
        ) : null}
        {shown && centerNotice ? (
          <div className="panel-inner is-empty" data-panel={shown}>
            {centerNotice}
          </div>
        ) : shown ? (
          <div className={`panel-inner ${questCard ? 'has-card' : ''}`} data-panel={shown}>
            {noAi ? (
              // Sin IA el título ya está en la pestaña: en el Diario se queda el selector del día (y lo nuevo).
              shown === 'huellas' && hDay ? (
                <div className="p-head">
                  <HuellasDayNav days={hDays} day={hDay} onDay={setHDate} />
                  <HuellasFreshBadge fresh={hFresh} onDay={setHDate} />
                </div>
              ) : null
            ) : (
            <>
            {/* Solo en el tema «Juego»: el icono del panel en el hueco redondo del marco */}
            <span className="p-crest" aria-hidden>
              <Ico name={PANELS.find((p) => p.id === shown)?.icon ?? 'inv_misc_note_01'} px={56} />
            </span>
            <div className="p-head">
              {/* Diario: primero la fecha, luego el título y el badge de lo nuevo desde el último /reload */}
              {shown === 'huellas' && hDay ? <HuellasDayNav days={hDays} day={hDay} onDay={setHDate} /> : null}
              <h2>
                {t(`panel.${shown}` as TKey)}
                {headCount ? <span className="pc">{headCount}</span> : null}
              </h2>
              {shown === 'huellas' ? <HuellasFreshBadge fresh={hFresh} onDay={setHDate} /> : null}
              <button type="button" className="ib close-btn" onClick={() => onToggle('')} aria-label={t('panel.close')} data-tip={t('common.close')}>
                <Icon name="x" />
              </button>
            </div>
            </>
            )}
            {(details || shown === 'professions') && SEARCH_PLACEHOLDER[shown] ? (
              <div className="p-tools">
                <label className="search">
                  <Icon name="search" />
                  <input
                    type="search"
                    value={search}
                    placeholder={t(SEARCH_PLACEHOLDER[shown]!)}
                    spellCheck={false}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                      // Esc limpia la búsqueda (sin ocultar Arky) si hay algo escrito.
                      if (e.key === 'Escape' && search) {
                        e.stopPropagation();
                        setSearch('');
                      }
                    }}
                  />
                </label>
                {shown === 'quests' ? (
                  <Seg
                    className="view"
                    ariaLabel={t('panel.questView')}
                    value={questRoutes ? 'routes' : 'list'}
                    onChange={(v) => {
                      setQuestRoutes(v === 'routes');
                      writePref('arky.questRoutes', v === 'routes');
                    }}
                    options={[
                      { value: 'list', label: <Icon name="list" />, tip: `${t('panel.simple')}\n${t('panel.simpleTip')}`, ariaLabel: t('panel.simple') },
                      { value: 'routes', label: <Icon name="route" />, tip: `${t('panel.routes')}\n${t('panel.routesTip')}`, ariaLabel: t('panel.routes') },
                    ]}
                  />
                ) : null}
              </div>
            ) : null}
            {/* Objetos: los filtros, debajo del buscador (la rueda del ratón los pasa de lado) */}
            {shown === 'items' && bagChips.length > 1 ? (
              <div
                className="chips bag-filters"
                role="radiogroup"
                aria-label={t('panel.bagFilters')}
                onWheel={(e) => {
                  if (e.deltaY) e.currentTarget.scrollLeft += e.deltaY;
                }}
              >
                {bagChips.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={activeBagFilter === f.id}
                    className={`chip ${activeBagFilter === f.id ? 'on' : ''}`}
                    onClick={() => setBagFilter(f.id)}
                  >
                    {f.label}
                    <span className="chip-n">{f.n}</span>
                  </button>
                ))}
              </div>
            ) : null}
            <div
              className={`p-body ${shown === 'huellas' ? 'fill' : ''}`}
              key={`${shown}-${questRoutes}`}
              onScroll={() => setHover(null)}
            >
              {loading ? (
                <>
                  <div className="sk s" />
                  {Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="sk" />
                  ))}
                </>
              ) : (
                body
              )}
            </div>
            {questCard ? <QuestCard key={questAttachment(t, questCard).key} q={questCard} color={questColor(questCard.level, playerLevel)} /> : null}
          </div>
        ) : null}
      </aside>

      {noAi ? null : (
      <nav className="rail" ref={railRef} aria-label={t('panel.hint')}>
        <span className="rail-ind" ref={indRef} aria-hidden />
        {PANELS.map((p) => (
          <button
            key={p.id}
            type="button"
            data-id={p.id}
            className={`rbtn ${p.id === 'huellas' && hUnseen ? 'fresh' : ''}`}
            aria-pressed={open === p.id}
            data-tip={`${railTip[p.id]}\n${open === p.id ? t('panel.railClose') : t('panel.railOpen')}`}
            onClick={() => onToggle(open === p.id ? '' : p.id)}
          >
            <Ico name={p.icon} px={32} alt={t(`panel.${p.id}` as TKey)} />
            {railCount[p.id] ? (
              <span className={`count ${p.id === 'items' && bagsAlmostFull ? 'warn' : ''}`}>
                <span>{railCount[p.id]}</span>
              </span>
            ) : null}
            <span className="rlabel">{t(`panel.${p.id}` as TKey)}</span>
          </button>
        ))}
        {/* Abajo del todo, aparte de los paneles: el Mercado (la subasta entera, a pantalla completa) */}
        <button
          type="button"
          data-id="market"
          className="rbtn rb-end"
          aria-pressed={marketOpen}
          data-tip={[...marketTipLines, t('market.railOpen')].filter(Boolean).join('\n')}
          onClick={() => setMarketOpen(true)}
        >
          <Ico name="inv_misc_coin_02" px={32} alt={t('market.title')} />
          {marketGain ? (
            <span className="count">
              <span>{marketGain}</span>
            </span>
          ) : null}
          <span className="rlabel">{t('market.title')}</span>
        </button>
      </nav>
      )}

      <Market
        open={marketOpen}
        onClose={() => setMarketOpen(false)}
        updatedAt={game?.updatedAt ?? 0}
        search={marketSearch}
        // Sin IA, su clic derecho no pregunta a Arky
        onAsk={
          noAi
            ? undefined
            : (a) => {
                setMarketOpen(false);
                onAttachNewChat(a);
              }
        }
      />

      {menu && shownMenu.length ? (
        <ContextMenu x={menu.x} y={menu.y} title={menu.attachment.label} onClose={() => setMenu(null)} items={shownMenu} />
      ) : null}

      {/* Tooltip del juego del objeto bajo el ratón (fuera del panel: sus animaciones moverían la referencia) */}
      {hover && open && (shown === 'items' || shown === 'equipment') ? <ItemCard hover={hover} labels={game?.stats?.labels ?? {}} /> : null}
    </>
  );
}

/**
 * Sin IA, al lado de la lista de Misiones: la ficha de la elegida. El título en su color de dificultad; el nivel, la
 * zona y si está lista; los objetivos; a quién se entrega (con el /way para copiar); y abrirla en Wowhead o copiar
 * su nombre.
 */
function QuestCard({ q, color }: { q: QuestDetail; color: string }) {
  const t = useT();
  const ti = q.turnIn;
  return (
    <section className="qcard" aria-label={t('panel.questCard')}>
      <h3 className="qcard-title" style={{ color }}>
        {q.title}
      </h3>
      <div className="qcard-sub">
        {q.level ? (
          <span>
            {t('panel.levelN', { n: q.level })}
            {q.group ? '+' : ''}
          </span>
        ) : null}
        {q.zone ? <span>{q.zone}</span> : null}
        {q.complete ? (
          <span className="tag-ready">{t('panel.questReady')}</span>
        ) : q.failed ? (
          <span className="tag-failed">{t('panel.failedTag')}</span>
        ) : (
          <span className="qcard-tag">{t('panel.questInProgress')}</span>
        )}
      </div>

      <div className="grp static">{t('panel.objectives')}</div>
      {q.objectives.length ? (
        q.objectives.map((o, i) => (
          <div key={i} className={`qcard-obj ${o.done ? 'done' : ''}`}>
            <i aria-hidden />
            <span>{o.text}</span>
          </div>
        ))
      ) : (
        <div className="qcard-none">{t('panel.noObjectives')}</div>
      )}

      <div className="grp static">{t('panel.turnInHead')}</div>
      {ti ? (
        <>
          <div className="qcard-npc" data-tip={t('panel.turnInSource')}>
            <b>{ti.name}</b>
            {ti.sub || ti.zone ? <span>{[ti.sub, ti.zone].filter(Boolean).join(', ')}</span> : null}
          </div>
          {ti.way ? <WayBlock command={ti.way} /> : null}
        </>
      ) : (
        <div className="qcard-none">{t('panel.noTurnIn')}</div>
      )}

      <div className="qcard-acts">
        <button type="button" className="qcard-btn" disabled={!q.id} onClick={() => q.id && openWowhead(`quest=${q.id}`)}>
          <Icon name="external" />
          {t('panel.openWowhead')}
        </button>
        <button type="button" className="qcard-btn" onClick={() => void copyName(t, q.title, false)}>
          <Icon name="copy" />
          {t('panel.copyName')}
        </button>
      </div>
    </section>
  );
}
