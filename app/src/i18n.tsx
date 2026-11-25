import { createContext, useCallback, useContext } from 'react';
import es from '../i18n/es.json';
import en from '../i18n/en.json';

// Traducciones de la interfaz. Los textos están en `i18n/<idioma>.json` (compartidos con el proceso
// principal); `es.json` es la referencia y la prueba `scripts/test-i18n.cjs` comprueba que los demás
// idiomas tengan exactamente las mismas claves y variables.
//
// Uso: const t = useT();  t('panel.noMatches', { q: 'mankrik' })

export type Lang = 'es' | 'en';
export type LangSetting = 'auto' | Lang;
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'es', label: 'Español' },
  { id: 'en', label: 'English' },
];

type Dict = typeof es;
// Todas las claves posibles, con puntos: 'panel.noMatches', 'settings.signIn'…
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];
export type TKey = Leaves<Dict>;
export type Vars = Record<string, string | number>;
export type T = (key: TKey, vars?: Vars) => string;

const DICTS: Record<Lang, unknown> = { es, en };

function lookup(dict: unknown, key: string): string | undefined {
  let node: unknown = dict;
  for (const part of key.split('.')) {
    if (!node || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return typeof node === 'string' ? node : undefined;
}

/** Texto traducido con sus variables {asi}. Si falta en un idioma, usa el español; si tampoco, la clave. */
export function translate(lang: Lang, key: TKey, vars?: Vars): string {
  const text = lookup(DICTS[lang], key) ?? lookup(DICTS.es, key) ?? key;
  return vars ? text.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m)) : text;
}

/**
 * Idioma de la interfaz: el elegido en Ajustes; en "automático", el del cliente de WoW (esMX, enUS…),
 * y si no hay datos del juego, el de Windows. Otros idiomas, de momento, en inglés.
 */
export function resolveLang(setting: LangSetting | undefined, gameLocale?: string, systemLocale?: string): Lang {
  if (setting === 'es' || setting === 'en') return setting;
  const locale = gameLocale || systemLocale || '';
  if (/^es/i.test(locale)) return 'es';
  return 'en';
}

export const LangContext = createContext<Lang>('es');

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): T {
  const lang = useLang();
  return useCallback((key: TKey, vars?: Vars) => translate(lang, key, vars), [lang]);
}

/** "hace 3 min" / "3 min ago". */
export function timeAgo(t: T, ms?: number): string {
  if (!ms) return '';
  const min = Math.round((Date.now() - ms) / 60000);
  if (min < 1) return t('time.now');
  if (min < 60) return t('time.minutes', { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return t('time.hours', { n: h });
  return t('time.days', { n: Math.round(h / 24) });
}

/** Hora corta en el formato del idioma (14:05 / 2:05 PM). */
export function formatClock(lang: Lang, ms?: number): string {
  if (!ms) return '';
  return new Date(ms).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
}
