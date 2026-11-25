import type { T, TKey } from './i18n';
import type { ApiMessage, Attachment, ChatMessage, EquipmentDetail, ImageInfo, ItemDetail, Profession, QuestDetail } from './types';

// Convierte misiones y objetos del juego en "adjuntos" para una pregunta, y los mete en el texto
// que recibe la IA. El texto del adjunto (detail) sale en el idioma de la interfaz: se ve en su
// tooltip y la IA lo entiende igual en cualquier idioma.

const qualityName = (t: T, q: number | null) => (q != null && q >= 0 && q <= 7 ? t(`quality.${q}` as TKey) : '');

/** "calidad poco común, id de objeto 3036" (lo que haya). */
function itemExtra(t: T, quality: number | null, id: number | null): string {
  const parts = [
    qualityName(t, quality) ? t('attach.qualityPart', { quality: qualityName(t, quality) }) : '',
    id ? t('attach.itemIdPart', { id }) : '',
  ].filter(Boolean);
  return parts.join(', ');
}

export function questAttachment(t: T, q: QuestDetail): Attachment {
  const objectives = q.objectives.map((o) => `${o.text}${o.done ? ` ${t('attach.objectiveDone')}` : ''}`).join('; ');
  const where = [
    q.level ? t('attach.questDetailLevel', { level: q.level }) : '',
    q.zone,
    q.group ? t('attach.questDetailGroup', { n: q.group }) : '',
  ]
    .filter(Boolean)
    .join(', ');
  return {
    kind: 'quest',
    key: `quest:${q.id ?? q.title}`,
    label: q.title,
    icon: q.complete ? 'inv_misc_note_02' : 'inv_misc_note_01',
    detail:
      t('attach.questDetail', {
        title: q.title,
        where: where ? ` (${where})` : '',
        id: q.id ? t('attach.questDetailId', { id: q.id }) : '',
      }) +
      (q.complete ? t('attach.questDetailComplete') : '') +
      (q.failed ? t('attach.questDetailFailed') : '') +
      (objectives ? t('attach.questDetailObjectives', { list: objectives }) : ''),
  };
}

export function itemAttachment(t: T, it: ItemDetail, icon?: string | null): Attachment {
  const extra = itemExtra(t, it.quality, it.id);
  return {
    kind: 'item',
    key: `item:${it.id ?? it.name}`,
    label: it.count > 1 ? `${it.name} x${it.count}` : it.name,
    quality: it.quality,
    icon,
    detail: t('attach.itemDetail', { name: it.name, count: it.count, extra: extra ? `, ${extra}` : '' }),
  };
}

export function equipmentAttachment(t: T, e: EquipmentDetail, icon?: string | null): Attachment {
  const extra = itemExtra(t, e.quality, e.id);
  return {
    kind: 'equipment',
    key: `equip:${e.slot}:${e.id ?? e.name}`,
    label: e.name,
    quality: e.quality,
    icon,
    detail: t('attach.equipmentDetail', { slot: e.slot, name: e.name, extra: extra ? ` (${extra})` : '' }),
  };
}

export function professionAttachment(t: T, p: Profession): Attachment {
  return {
    kind: 'profession',
    key: `prof:${p.name}`,
    label: `${p.name} ${p.rank}/${p.max}`,
    icon: p.icon,
    detail: t('attach.professionDetail', { name: p.name, rank: p.rank, max: p.max }),
  };
}

export function imageAttachment(t: T, img: ImageInfo, label: string): Attachment {
  return {
    kind: 'image',
    key: `img:${img.id}`,
    label,
    imageId: img.id,
    thumb: img.thumb,
    detail: t('attach.imageDetail', { label, width: img.width, height: img.height }),
  };
}

/** Texto que recibe la IA: la pregunta más los adjuntos del juego (las imágenes van aparte). */
export function apiContent(m: ChatMessage): string {
  const game = (m.attachments ?? []).filter((a) => a.kind !== 'image');
  if (game.length === 0) return m.content;
  const list = game.map((a) => `- ${a.detail}`).join('\n');
  return `${m.content}\n\n[Adjuntado desde el juego]\n${list}`;
}

export function toApiMessage(m: ChatMessage): ApiMessage {
  if (m.role !== 'user') return { role: m.role, content: m.content };
  const images = (m.attachments ?? []).filter((a) => a.kind === 'image' && a.imageId).map((a) => a.imageId!);
  return { role: 'user', content: apiContent(m), ...(images.length ? { images } : {}) };
}
