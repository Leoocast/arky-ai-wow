import { SKINS, type Skin } from './types';

// Tema de la interfaz: <html data-skin="…"> (las reglas de cada tema están en src/skins/).
// Lo guarda el proceso principal con el resto de ajustes, y aquí se recuerda también en localStorage
// para ponerlo antes de que lleguen los ajustes (sin parpadear con el tema de siempre al arrancar).

const KEY = 'arky.skin';

export function cachedSkin(): Skin {
  try {
    const v = localStorage.getItem(KEY);
    return SKINS.includes(v as Skin) ? (v as Skin) : 'default';
  } catch {
    return 'default';
  }
}

export function applySkin(skin: Skin): void {
  const html = document.documentElement;
  if (skin === 'default') delete html.dataset.skin;
  else html.dataset.skin = skin;
  // Moderno y Clásico comparten las reglas de src/skins/wow.css; cambia solo la paleta.
  if (skin === 'moderno' || skin === 'clasico') html.dataset.wow = '';
  else delete html.dataset.wow;
  try {
    localStorage.setItem(KEY, skin);
  } catch {
    // sin almacenamiento: solo dura hasta cerrar
  }
}
