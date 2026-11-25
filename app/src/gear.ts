import type { EquipmentDetail, ItemDetail } from './types';
import type { T, TKey } from './i18n';
import { QUALITY_COLORS } from './wow';

// Ayudas para la vista de inventario y el panel de objetos: ranuras de la hoja de personaje, nivel de
// objeto medio, tooltip de Wowhead y la agrupación de la mochila.

/** Ranuras de la hoja de personaje, como en el juego: columna izquierda, derecha y armas abajo. */
export const DOLL_LEFT = ['HeadSlot', 'NeckSlot', 'ShoulderSlot', 'BackSlot', 'ChestSlot', 'ShirtSlot', 'TabardSlot', 'WristSlot'];
export const DOLL_RIGHT = ['HandsSlot', 'WaistSlot', 'LegsSlot', 'FeetSlot', 'Finger0Slot', 'Finger1Slot', 'Trinket0Slot', 'Trinket1Slot'];
export const DOLL_BOTTOM = ['MainHandSlot', 'SecondaryHandSlot', 'RangedSlot'];

/** Ranuras que no cuentan para el nivel de objeto medio. */
const COSMETIC = new Set(['ShirtSlot', 'TabardSlot']);

/** Nivel de objeto medio de lo que llevas (sin camisa ni tabardo); null si no hay datos. */
export function averageIlvl(equipment: EquipmentDetail[]): number | null {
  const list = equipment.filter((e) => e.ilvl && !COSMETIC.has(e.slotKey ?? ''));
  if (!list.length) return null;
  return Math.round((list.reduce((sum, e) => sum + (e.ilvl ?? 0), 0) / list.length) * 10) / 10;
}

// ---------- Tooltip de Wowhead ----------

const ALLOWED_TAGS = new Set(['TABLE', 'TBODY', 'TR', 'TD', 'TH', 'B', 'BR', 'SPAN', 'DIV', 'SMALL', 'I', 'P', 'UL', 'LI']);
const SAFE_CLASS = /^[\w\s-]{0,120}$/;

/**
 * Limpia el HTML del tooltip de Wowhead: solo etiquetas de texto y tablas, sin enlaces, imágenes,
 * estilos ni scripts; de los atributos solo se queda "class" (para los colores del juego).
 */
export function sanitizeTooltip(html: string): string {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';
  const clean = (node: Element) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as Element;
        if (el.tagName === 'A') {
          const span = doc.createElement('span');
          span.className = el.className;
          span.append(...el.childNodes);
          el.replaceWith(span);
          clean(span);
          continue;
        }
        if (!ALLOWED_TAGS.has(el.tagName)) {
          el.remove();
          continue;
        }
        for (const attr of [...el.attributes]) {
          if (attr.name !== 'class' || !SAFE_CLASS.test(attr.value)) el.removeAttribute(attr.name);
        }
        clean(el);
      }
    }
  };
  clean(root);
  return root.innerHTML;
}

// ---------- Mochila (compartido con el panel derecho) ----------

// Orden de los grupos de la mochila (por clase de objeto del juego). Lo demás va al final.
// 12 Misión, 0 Consumible, 7 Objetos comerciables, 5 Componente, 2 Arma, 4 Armadura, 9 Receta,
// 1 Contenedor, 6 Proyectil, 11 Carcaj, 3 Gema, 13 Llave, 15 Misceláneo.
const CLASS_ORDER = [12, 0, 7, 5, 2, 4, 9, 1, 6, 11, 3, 13, 15];
const CLASS_NAMED = new Set([0, 1, 2, 3, 4, 5, 6, 7, 9, 11, 12, 13, 15]);

/** Agrupa los objetos por tipo, con el nombre que da el juego (en tu idioma). */
export function groupItems(t: T, items: ItemDetail[]) {
  const groups = new Map<string, { key: string; title: string; order: number; items: ItemDetail[] }>();
  for (const it of items) {
    const key = it.classId != null ? `c${it.classId}` : it.type ? `t${it.type}` : 'none';
    let g = groups.get(key);
    if (!g) {
      const idx = it.classId != null ? CLASS_ORDER.indexOf(it.classId) : -1;
      g = {
        key,
        title:
          it.type ||
          (it.classId != null && CLASS_NAMED.has(it.classId) ? t(`panel.itemClass.${it.classId}` as TKey) : '') ||
          t('panel.otherGroup'),
        order: idx === -1 ? 100 : idx,
        items: [],
      };
      groups.set(key, g);
    }
    g.items.push(it);
  }
  return [...groups.values()].sort((x, y) => x.order - y.order || x.title.localeCompare(y.title));
}

// Búsqueda sin distinguir mayúsculas ni tildes.
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export const FALLBACK_ICON = 'inv_misc_questionmark';

/** Borde del hueco: solo se colorea de "poco común" hacia arriba, como en el juego. */
export const ringColor = (q: number | null) => (q != null && q >= 2 ? QUALITY_COLORS[q] : q === 0 ? '#4b4b4b' : '#3a404c');

