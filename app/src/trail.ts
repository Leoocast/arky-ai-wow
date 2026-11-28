// La traza del Diario (addon 1.0.4): por donde fuiste cada día, para dibujarla en el mapa del mundo.
// Cada línea es un texto: una letra de cómo ibas ("s" por tierra o agua, "v" en ruta de vuelo, "f" como fantasma)
// y sus puntos, 6 caracteres de base 64 cada uno (x y luego y, 3 caracteres cada uno, el de más peso primero), en
// décimas de «unidad del mundo»: píxeles del arte del mapa de Azeroth (1002 x 668), como en OpenMap.
// (El formato lo escribe addon/ArkyAI/ArkyAI.lua, noteTrail.)

export type TrailMode = 's' | 'v' | 'f';

export interface TrailLine {
  mode: TrailMode;
  /** x, y, x, y... en unidades del mundo. */
  pts: number[];
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALUE: Record<string, number> = Object.fromEntries([...B64].map((c, i) => [c, i]));

const num = (s: string, at: number) => (VALUE[s[at]] * 4096 + VALUE[s[at + 1]] * 64 + VALUE[s[at + 2]]) / 10;

export function decodeTrail(lines: string[] | undefined): TrailLine[] {
  const out: TrailLine[] = [];
  for (const s of lines ?? []) {
    const mode = s[0];
    if (mode !== 's' && mode !== 'v' && mode !== 'f') continue;
    const pts: number[] = [];
    for (let i = 1; i + 6 <= s.length; i += 6) {
      const x = num(s, i);
      const y = num(s, i + 3);
      if (Number.isFinite(x) && Number.isFinite(y)) pts.push(x, y);
    }
    if (pts.length) out.push({ mode, pts });
  }
  return out;
}

/** Un mob matado (addon 1.0.4): dónde estabas (unidades del mundo), el segundo del día y su nombre ('' si no se supo). */
export interface Kill {
  x: number;
  y: number;
  t: number;
  name: string;
}

const int = (s: string, at: number, len: number) => {
  let n = 0;
  for (let i = 0; i < len; i++) n = n * 64 + VALUE[s[at + i]];
  return n;
};

/** Los mobs de un día: 11 caracteres cada uno (x e y como la traza, el segundo del día y el número de su nombre). */
export function decodeKills(raw: string | undefined, names: string[] | undefined): Kill[] {
  const out: Kill[] = [];
  for (let i = 0; raw && i + 11 <= raw.length; i += 11) {
    const k = { x: num(raw, i), y: num(raw, i + 3), t: int(raw, i + 6, 3), name: names?.[int(raw, i + 9, 2) - 1] || '' };
    if (Number.isFinite(k.x) && Number.isFinite(k.y)) out.push(k);
  }
  return out;
}

export function trailBounds(lines: TrailLine[]): Bounds | null {
  let b: Bounds | null = null;
  for (const l of lines) {
    for (let i = 0; i < l.pts.length; i += 2) {
      const x = l.pts[i];
      const y = l.pts[i + 1];
      if (!b) b = { x0: x, y0: y, x1: x, y1: y };
      else {
        b.x0 = Math.min(b.x0, x);
        b.y0 = Math.min(b.y0, y);
        b.x1 = Math.max(b.x1, x);
        b.y1 = Math.max(b.y1, y);
      }
    }
  }
  return b;
}
