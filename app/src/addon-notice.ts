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
  return { kind: res.fresh && res.wowRunning ? 'warn' : 'ok', text };
}

/** Hay que (re)instalar: no está o no es la versión que trae la app. */
export function addonNeedsInstall(addon: AddonInstallResult['state']['addon'] | undefined): boolean {
  if (!addon?.installedVersion) return true;
  return Boolean(addon.bundledVersion && addon.installedVersion !== addon.bundledVersion);
}
