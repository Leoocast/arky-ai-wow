import type { T } from './i18n';
import type { AddonInstallResult } from './types';

/**
 * Qué decirle al jugador después de instalar el addon. La primera vez WoW no lo ve hasta que se vuelve
 * a abrir el juego (con /reload no basta); si solo se actualizó, sí vale /reload.
 */
export function addonInstallNotice(t: T, res: AddonInstallResult): { kind: 'ok' | 'warn'; text: string } {
  if (!res.ok) return { kind: 'warn', text: res.error ?? t('settings.addonInstallFailed') };
  const version = res.version ?? '';
  const text = res.fresh
    ? res.wowRunning
      ? t('settings.addonInstalledRestart', { version })
      : t('settings.addonInstalledNext', { version })
    : t('settings.addonInstalled', { version });
  // Con varias versiones del juego (WoW Forever y Retail), en cuáles quedó.
  const games = res.games && res.games.length > 1 ? ` ${t('settings.addonInstalledIn', { list: listText(t, res.games) })}` : '';
  return { kind: res.fresh && res.wowRunning ? 'warn' : 'ok', text: text + games };
}

/** «WoW Forever y Retail», «A, B y C». */
export function listText(t: T, items: string[]): string {
  if (items.length < 2) return items.join('');
  return t('settings.listLast', { list: items.slice(0, -1).join(', '), last: items[items.length - 1] });
}

/** ¿Es la versión a más nueva que la b? («1.0.5» > «1.0.4»; por números, no por texto). */
export function isNewerVersion(a: string | undefined, b: string | undefined): boolean {
  const pa = String(a || '').split('.').map(Number);
  const pb = String(b || '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

/** Hay que (re)instalar: no está o no es la versión que trae la app. */
export function addonNeedsInstall(addon: AddonInstallResult['state']['addon'] | undefined): boolean {
  if (!addon?.installedVersion) return true;
  return Boolean(addon.bundledVersion && addon.installedVersion !== addon.bundledVersion);
}
