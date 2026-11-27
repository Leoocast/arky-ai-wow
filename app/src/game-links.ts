import type { T } from './i18n';
import { qualityColor } from './wow';
import type { ContextSummary } from './types';

// Enlaces del juego dentro de las respuestas: los nombres que la app conoce por el addon (objetos de la
// mochila y el equipo, misiones del registro, PNJ de entrega y zonas) se pintan como en el chat de WoW:
// [Objeto] con el color de su calidad, [Misión] en amarillo, PNJ en verde y lugares en dorado.
// Es un plugin de remark: trabaja sobre el árbol del Markdown, así que nunca toca código, enlaces ni HTML.

type Kind = 'item' | 'quest' | 'npc' | 'place';

interface Entry {
  kind: Kind;
  /** Calidad del objeto (0 gris … 5 naranja). */
  quality?: number | null;
  tip?: string;
  tipColor?: string;
}

export interface GameLexicon {
  re: RegExp;
  byName: Map<string, Entry>;
}

/** Lo que se usa al pintar; lo pone App con buildLexicon cada vez que cambian los datos del juego. */
let current: GameLexicon | null = null;
export function setGameLexicon(lex: GameLexicon | null): void {
  current = lex;
}

const MIN_LEN = 3;
const key = (s: string) => s.toLocaleLowerCase();
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function buildLexicon(summary: ContextSummary | undefined, t: T): GameLexicon | null {
  if (!summary?.available) return null;
  const byName = new Map<string, Entry>();
  // El primero que llega se queda: misiones, luego objetos, PNJ y lugares.
  const add = (name: string | undefined, entry: Entry) => {
    const n = name?.trim();
    if (!n || n.length < MIN_LEN || byName.has(key(n))) return;
    byName.set(key(n), entry);
  };

  const d = summary.details;
  for (const q of d?.quests ?? []) {
    const lines = [q.level != null ? t('chat.linkQuest', { level: q.level }) : t('chat.linkQuestNoLevel')];
    if (q.zone) lines[0] += ` · ${q.zone}`;
    if (q.complete) lines.push(t('chat.linkQuestReady'));
    if (q.turnIn?.name) lines.push(t('chat.linkTurnIn', { npc: q.turnIn.name }));
    add(q.title, { kind: 'quest', tip: `${q.title}\n${lines.join('\n')}`, tipColor: '#ffd100' });
  }
  for (const e of d?.equipment ?? []) {
    add(e.name, {
      kind: 'item',
      quality: e.quality,
      tip: `${e.name}\n${t('chat.linkEquipped', { slot: e.slot })}`,
      tipColor: qualityColor(e.quality) ?? '#ffffff',
    });
  }
  for (const it of d?.items ?? []) {
    add(it.name, {
      kind: 'item',
      quality: it.quality,
      tip: `${it.name}\n${it.count > 1 ? t('chat.linkInBagsCount', { count: it.count }) : t('chat.linkInBags')}`,
      tipColor: qualityColor(it.quality) ?? '#ffffff',
    });
  }
  for (const q of d?.quests ?? []) {
    if (q.turnIn?.kind === 'npc') {
      const where = [q.turnIn.sub, q.turnIn.zone].filter(Boolean).join(', ');
      add(q.turnIn.name, {
        kind: 'npc',
        tip: `${q.turnIn.name}\n${t('chat.linkNpc', { quest: q.title })}${where ? `\n${where}` : ''}`,
        tipColor: '#3fd13f',
      });
    }
  }
  const c = summary.character;
  for (const place of [c?.zone, c?.subzone, c?.continent, ...(d?.quests ?? []).flatMap((q) => [q.zone, q.turnIn?.zone, q.turnIn?.sub])]) {
    add(place, { kind: 'place' });
  }

  if (!byName.size) return null;
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(escapeRe);
  // Sin letras ni números pegados a los lados: «Cuero» no se pinta dentro de «Cuerolargo».
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
  return { re, byName };
}

// ---------- El plugin ----------

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: Record<string, unknown>;
}

// Dentro de estos no se busca nada (código, enlaces, imágenes, HTML).
const SKIP = new Set(['code', 'inlineCode', 'link', 'linkReference', 'image', 'imageReference', 'html', 'definition']);

function linkNode(text: string, e: Entry): MdNode {
  const className = ['gl', `gl-${e.kind}`];
  if (e.kind === 'item') className.push(`q${e.quality ?? 1}`);
  const hProperties: Record<string, unknown> = { className };
  if (e.tip) {
    hProperties.dataTip = e.tip;
    if (e.tipColor) hProperties.dataTipColor = e.tipColor;
  }
  // Un nodo conocido (emphasis) con data.hName: remark-rehype lo convierte en <span> con estas propiedades.
  return { type: 'emphasis', data: { hName: 'span', hProperties }, children: [{ type: 'text', value: text }] };
}

function splitText(value: string, lex: GameLexicon): MdNode[] {
  const out: MdNode[] = [];
  let last = 0;
  lex.re.lastIndex = 0;
  for (let m = lex.re.exec(value); m; m = lex.re.exec(value)) {
    const entry = lex.byName.get(key(m[0]));
    if (!entry) continue;
    if (m.index > last) out.push({ type: 'text', value: value.slice(last, m.index) });
    out.push(linkNode(m[0], entry));
    last = m.index + m[0].length;
  }
  if (!out.length) return [{ type: 'text', value }];
  if (last < value.length) out.push({ type: 'text', value: value.slice(last) });
  return out;
}

function walk(node: MdNode, lex: GameLexicon): void {
  if (!node.children) return;
  const next: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value) next.push(...splitText(child.value, lex));
    else {
      if (!SKIP.has(child.type) && !(child.data && 'hName' in child.data)) walk(child, lex);
      next.push(child);
    }
  }
  node.children = next;
}

/** Plugin de remark (sin opciones): usa el léxico que haya puesto setGameLexicon. */
export function remarkGameLinks() {
  return (tree: MdNode) => {
    if (current) walk(tree, current);
  };
}
