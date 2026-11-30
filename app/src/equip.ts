// ¿Puede este personaje usar este objeto? Para la ficha del Mercado: equipo (armaduras y armas) y objetos de clase.
//
// Lo que sabe usar cada personaje lo dice el juego (addon 1.0.6: MarketChar.profs, "clase:subclase" de objeto). Si
// el personaje aún no ha hecho /reload con ese addon, se usa lo que puede llevar su clase en el WoW clásico (RULES).
import type { MarketChar } from './types';

/** Número de clase del juego (el de Wowhead en «Clases: …») -> classFile. */
export const CLASS_IDS: Record<number, string> = {
  1: 'WARRIOR',
  2: 'PALADIN',
  3: 'HUNTER',
  4: 'ROGUE',
  5: 'PRIEST',
  6: 'DEATHKNIGHT',
  7: 'SHAMAN',
  8: 'MAGE',
  9: 'WARLOCK',
  10: 'MONK',
  11: 'DRUID',
  12: 'DEMONHUNTER',
  13: 'EVOKER',
};

// Armaduras (4): 1 tela, 2 cuero, 3 malla, 4 placas, 6 escudos, 7 libros, 8 ídolos, 9 tótems, 10 sigilos.
// Armas (2): 0 hachas, 1 hachas de dos manos, 2 arcos, 3 armas de fuego, 4 mazas, 5 mazas de dos manos, 6 armas de
// asta, 7 espadas, 8 espadas de dos manos, 10 bastones, 13 armas de puño, 15 dagas, 16 arrojadizas, 18 ballestas,
// 19 varitas.
const armor = (...s: number[]) => s.map((n) => `4:${n}`);
const weapon = (...s: number[]) => s.map((n) => `2:${n}`);
const RULES: Record<string, string[]> = {
  WARRIOR: [...armor(2, 3, 4, 6), ...weapon(0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 13, 15, 16, 18)],
  PALADIN: [...armor(2, 3, 4, 6, 7), ...weapon(0, 1, 4, 5, 6, 7, 8)],
  HUNTER: [...armor(2, 3), ...weapon(0, 1, 2, 3, 6, 7, 8, 10, 13, 15, 16, 18)],
  ROGUE: [...armor(2), ...weapon(2, 3, 4, 7, 13, 15, 16, 18)],
  PRIEST: [...weapon(4, 10, 15, 19)],
  SHAMAN: [...armor(2, 3, 6, 9), ...weapon(0, 1, 4, 5, 10, 13, 15)],
  MAGE: [...weapon(7, 10, 15, 19)],
  WARLOCK: [...weapon(7, 10, 15, 19)],
  DRUID: [...armor(2, 8), ...weapon(4, 5, 10, 13, 15)],
  DEATHKNIGHT: [...armor(2, 3, 4, 10), ...weapon(0, 1, 4, 5, 6, 7, 8)],
};

// Lo que lleva cualquiera: tela, anillos, collares, abalorios y demás (armadura 0), armas «varias» y cañas de pescar.
const ANYONE = new Set(['4:0', '4:1', '2:14', '2:20']);

/** ¿Es una pieza de equipo (algo que se pone)? */
export const isGear = (c: number | null, slot: string) => (c === 2 || c === 4) && Boolean(slot) && slot !== 'INVTYPE_NON_EQUIP_IGNORE';

/** Las clases de «Clases: …» del tooltip de Wowhead (sin limpiar); [] si es para todas. */
export function tooltipClasses(html: string): string[] {
  const block = /wowhead-tooltip-item-classes[^]*?<\/div>/.exec(html);
  if (!block) return [];
  return [...block[0].matchAll(/class=(\d+)/g)].map((m) => CLASS_IDS[Number(m[1])]).filter(Boolean);
}

export type UseKind = 'ok' | 'level' | 'learn' | 'no';

export interface UseVerdict {
  k: UseKind;
  /** Por qué: la clase no puede llevar ese tipo, solo para otras clases, falta nivel o aún no lo ha aprendido. */
  why: 'ok' | 'class' | 'type' | 'level' | 'learn';
  /** ¿Se sabe por el juego (addon 1.0.6) o es lo que suele poder su clase? */
  fromGame: boolean;
}

/**
 * Qué pasa si este personaje quiere usar el objeto.
 * item: clase (c), subclase (s), ranura (slot) y nivel para usarlo (req). classes: las de «Clases: …» ([] = todas).
 */
export function canUse(
  ch: Pick<MarketChar, 'classFile' | 'level' | 'profs'>,
  item: { c: number | null; s: number | null; slot: string; req: number | null },
  classes: string[],
): UseVerdict {
  const fromGame = Boolean(ch.profs);
  if (classes.length && !classes.includes(ch.classFile)) return { k: 'no', why: 'class', fromGame };
  if (isGear(item.c, item.slot) && item.s != null) {
    const key = `${item.c}:${item.s}`;
    if (!ANYONE.has(key)) {
      const byClass = (RULES[ch.classFile] ?? []).includes(key);
      if (ch.profs) {
        if (!ch.profs.includes(key)) return byClass ? { k: 'learn', why: 'learn', fromGame } : { k: 'no', why: 'type', fromGame };
      } else if (!byClass) {
        return { k: 'no', why: 'type', fromGame };
      }
    }
  }
  if (item.req && item.req > ch.level) return { k: 'level', why: 'level', fromGame };
  return { k: 'ok', why: 'ok', fromGame };
}
