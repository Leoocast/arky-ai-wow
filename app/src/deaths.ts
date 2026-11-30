// Quién o qué te mató (addon 1.0.6), en palabras: para la calavera del mapa (TrailMap.tsx), la lista del Diario
// (Huellas.tsx) y el repaso del día (Replay.tsx).
import type { T, TKey } from './i18n';
import type { DeathCause } from './types';

// Lo que te mató cuando no fue nadie (el resumen de muerte del juego lo llama así).
const ENV_DEATH: Record<string, TKey> = {
  FALLING: 'huellas.map.envFalling',
  DROWNING: 'huellas.map.envDrowning',
  FATIGUE: 'huellas.map.envFatigue',
  FIRE: 'huellas.map.envFire',
  LAVA: 'huellas.map.envLava',
  SLIME: 'huellas.map.envSlime',
};

/** «Te mató X» o qué del entorno. */
export function causeTitle(tr: T, c: DeathCause): string {
  return c.name ? tr('huellas.map.killedBy', { name: c.name }) : ENV_DEATH[c.env] ? tr(ENV_DEATH[c.env]) : tr('huellas.map.died');
}

/** El golpe final: con qué y cuánto quitó ('' si no se sabe nada de él). */
export function blowText(tr: T, c: DeathCause, locale: string): string {
  const amount = c.amount.toLocaleString(locale);
  if (c.spell) return c.amount ? tr('huellas.map.blow', { spell: c.spell, amount }) : tr('huellas.map.blowSpell', { spell: c.spell });
  return c.amount ? tr('huellas.map.blowAmount', { amount }) : '';
}
