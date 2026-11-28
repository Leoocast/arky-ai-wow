import { SKINS, type Mascot, type MascotStyle, type Skin } from './types';

// Tema de la interfaz: <html data-skin="…"> (las reglas de cada tema están en src/skins/).
// Lo guarda el proceso principal con el resto de ajustes, y aquí se recuerda también en localStorage
// para ponerlo antes de que lleguen los ajustes (sin parpadear con el tema de siempre al arrancar).

const KEY = 'arky.skin';

// Lo que se ve por defecto (lo mismo que DEFAULT_SETTINGS en electron/main.cjs): Moderno y solo el botón.
export const DEFAULT_SKIN: Skin = 'moderno';
export const DEFAULT_MASCOT: Mascot = 'boton';

export function cachedSkin(): Skin {
  try {
    const v = localStorage.getItem(KEY);
    return SKINS.includes(v as Skin) ? (v as Skin) : DEFAULT_SKIN;
  } catch {
    return DEFAULT_SKIN;
  }
}

export function applySkin(skin: Skin): void {
  const html = document.documentElement;
  if (skin === 'default') delete html.dataset.skin;
  else html.dataset.skin = skin;
  // Moderno, Clásico y Juego comparten las reglas de src/skins/wow.css; Juego pone encima las texturas.
  if (skin !== 'default') html.dataset.wow = '';
  else delete html.dataset.wow;
  try {
    localStorage.setItem(KEY, skin);
  } catch {
    // sin almacenamiento: solo dura hasta cerrar
  }
  shownSkin = skin;
  updateLook();
}

// Opción y estilo de la mascota (Ajustes → Apariencia), para Companion.tsx (se entera con subscribeMascot).
// El estilo 'auto' es el del tema de la interfaz (el último que se puso con applySkin). Además,
// <html data-mascot="…"> sirve a styles.css para quitarla del chat con «oculta».
export interface MascotLook {
  mascot: Mascot;
  style: Skin;
}

let shownSkin: Skin = DEFAULT_SKIN;
let chosen: { mascot: Mascot; style: MascotStyle } = { mascot: DEFAULT_MASCOT, style: 'auto' };
let look: MascotLook = { mascot: DEFAULT_MASCOT, style: DEFAULT_SKIN };
const lookListeners = new Set<() => void>();

function updateLook(): void {
  const style = chosen.style === 'auto' ? shownSkin : chosen.style;
  if (look.mascot === chosen.mascot && look.style === style) return;
  look = { mascot: chosen.mascot, style };
  lookListeners.forEach((l) => l());
}

export function applyMascot(mascot: Mascot, style: MascotStyle = 'auto'): void {
  document.documentElement.dataset.mascot = mascot;
  chosen = { mascot, style };
  updateLook();
}

export const currentMascot = (): MascotLook => look;

export function subscribeMascot(listener: () => void): () => void {
  lookListeners.add(listener);
  return () => lookListeners.delete(listener);
}
