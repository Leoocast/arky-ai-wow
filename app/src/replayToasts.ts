// Lo que sale un momento encima del mapa al repasar el día (addon 1.0.8): el «?» de cada misión entregada con su
// experiencia, lo recogido de cada filón, hierba, mob desollado o pesca (con el icono del objeto) y cada subida de una
// profesión. Sale donde pasó, sube un poco y se va, y dura lo mismo a cualquier velocidad (LIFE segundos de repaso o
// de GIF). Se dibuja en el lienzo del mapa (TrailMap.tsx, drawReplay): así también sale en el GIF.
import type { T } from './i18n';
import { onLoaded, tile } from './mapTiles';
import { QUEST_GOLD, SKILL_BLUE, XP_COLOR } from './ReplayGif';
import type { Timeline, Toast } from './replayTimeline';
import type { GatherKind } from './types';
import { iconUrl } from './wow';

const LIFE = 2.6; // segundos que se ve cada uno
const POP = 0.2; // ... lo que tarda en salir
const FADE = 0.7; // ... y en irse
const RISE = 16; // px que sube mientras se ve
const MAX = 4; // a la vez, como mucho
const H = 22; // alto de cada uno
const ICON = 16;
const MAX_TEXT = 230; // px de texto como mucho
const SANS = "'Inter Variable', Inter, 'Segoe UI', sans-serif";

// Si no hay icono del objeto, el de la profesión; y si tampoco, un punto de su color.
const GATHER_ICON: Record<GatherKind, string> = {
  mine: 'trade_mining',
  herb: 'trade_herbalism',
  skin: 'inv_misc_pelt_wolf_01',
  fish: 'trade_fishing',
};
const GATHER_DOT: Record<GatherKind, string> = { mine: '#c9a27a', herb: '#7fd36b', skin: '#d9b27c', fish: '#6fb6ff' };

// El icono de cada objeto por su id: lo busca el proceso principal (Wowhead) y se guarda aquí; null si no se encontró.
const itemIcon = new Map<number, string | null>();
const asked = new Set<number>();

/** Pide los iconos de lo recogido en el día que aún no se tengan; cuando llegan, los mapas se vuelven a dibujar. */
export function wantItemIcons(tl: Timeline) {
  const ids = [...new Set(tl.toasts.flatMap((x) => (x.kind === 'gather' ? x.items.map((i) => i.id) : [])))].filter((id) => id > 0 && !asked.has(id));
  if (!ids.length || !window.arky?.getItemIcons) return;
  for (const id of ids) asked.add(id);
  window.arky
    .getItemIcons(ids)
    .then((found) => {
      for (const id of ids) itemIcon.set(id, found?.[id] ?? null);
      onLoaded.forEach((fn) => fn());
    })
    .catch(() => {
      for (const id of ids) asked.delete(id);
    });
}

/** La imagen del icono si ya ha llegado (se pide con CORS, como las teselas: el GIF la espera y puede leer el lienzo). */
const iconImage = (name: string | null | undefined) => (name ? tile(iconUrl(name, 36), true) : null);

type Piece = { text: string; color: string; font: string };

function piecesOf(e: Toast, t: T, locale: string): Piece[] {
  const main = `600 12px ${SANS}`;
  switch (e.kind) {
    case 'quest':
      return [
        { text: e.name || t('huellas.replay.evQuestUnknown'), color: QUEST_GOLD, font: main },
        ...(e.xp > 0 ? [{ text: `  ${t('huellas.replay.xp', { n: e.xp.toLocaleString(locale) })}`, color: XP_COLOR, font: `700 11px ${SANS}` }] : []),
      ];
    case 'gather':
      return e.items.map((it, i) => ({
        text: `${i ? ', ' : ''}${it.name}${it.n > 1 ? ` ×${it.n}` : ''}`,
        color: i ? '#d8d0bd' : '#ffffff',
        font: i ? `500 11.5px ${SANS}` : main,
      }));
    case 'skill':
      return [
        { text: e.name, color: SKILL_BLUE, font: main },
        { text: ` ${e.rank}`, color: '#ffffff', font: `700 12px ${SANS}` },
      ];
  }
}

/**
 * Los trozos de texto, para que no pasen de max px: se recorta el primero (el nombre, con «…») y lo demás (la
 * experiencia, el nivel) se queda entero; si ni así cabe, fuera lo de después. Devuelve su ancho.
 */
function fit(ctx: CanvasRenderingContext2D, pieces: Piece[], max: number): number {
  const width = (p: Piece) => {
    ctx.font = p.font;
    return ctx.measureText(p.text).width;
  };
  let rest = pieces.slice(1).reduce((n, p) => n + width(p), 0);
  while (pieces.length > 1 && rest > max * 0.6) {
    rest -= width(pieces[pieces.length - 1]);
    pieces.pop();
  }
  const first = pieces[0];
  if (width(first) + rest > max) {
    let s = first.text;
    ctx.font = first.font;
    while (s.length > 1 && ctx.measureText(`${s}…`).width + rest > max) s = s.slice(0, -1);
    first.text = `${s.trimEnd()}…`;
  }
  return width(first) + rest;
}

const easeOut = (k: number) => 1 - (1 - k) ** 3;
const easeBack = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

function drawIcon(ctx: CanvasRenderingContext2D, e: Toast, x: number, y: number) {
  if (e.kind === 'quest') {
    // El «?» amarillo de las misiones para entregar.
    ctx.font = `900 18px Georgia, 'Times New Roman', serif`;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.95)';
    ctx.strokeText('?', x + ICON / 2, y + ICON - 1);
    ctx.fillStyle = QUEST_GOLD;
    ctx.fillText('?', x + ICON / 2, y + ICON - 1);
    ctx.textAlign = 'left';
    return;
  }
  const img =
    e.kind === 'gather'
      ? iconImage(itemIcon.get(e.items[0].id)) || iconImage(GATHER_ICON[e.how])
      : iconImage(e.icon);
  if (img) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, ICON, ICON, 3);
    ctx.clip();
    ctx.drawImage(img, x, y, ICON, ICON);
    ctx.restore();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, ICON - 1, ICON - 1, 3);
    ctx.stroke();
    return;
  }
  ctx.beginPath();
  ctx.arc(x + ICON / 2, y + ICON / 2, 5, 0, Math.PI * 2);
  ctx.fillStyle = e.kind === 'gather' ? GATHER_DOT[e.how] : SKILL_BLUE;
  ctx.fill();
  ctx.strokeStyle = 'rgba(28, 16, 6, 0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

const BORDER: Record<Toast['kind'], string> = {
  quest: 'rgba(255, 209, 0, 0.55)',
  gather: 'rgba(255, 255, 255, 0.2)',
  skill: 'rgba(143, 184, 255, 0.55)',
};

/**
 * Los que se ven en el segundo jugado p (speed: segundos del día por segundo de repaso o de GIF). X e Y pasan del mundo
 * al lienzo (w × h). from: en el modo recorte del GIF, lo de antes del tramo no sale.
 */
export function drawToasts(
  ctx: CanvasRenderingContext2D,
  tl: Timeline,
  p: number,
  speed: number,
  X: (x: number) => number,
  Y: (y: number) => number,
  w: number,
  h: number,
  t: T,
  locale: string,
  from = -Infinity,
) {
  const list = tl.toasts;
  if (!list.length || speed <= 0) return;
  // Los que se ven, del más nuevo al más viejo; de una profesión que sube varias veces seguidas, solo el último nivel.
  let i = list.length;
  while (i > 0 && list[i - 1].p > p) i--;
  const shown: { e: Toast; a: number }[] = [];
  for (let k = i - 1; k >= 0 && shown.length < MAX; k--) {
    const e = list[k];
    const a = (p - e.p) / speed;
    if (a >= LIFE || e.p < from) break;
    if (e.kind === 'skill' && shown.some((s) => s.e.kind === 'skill' && s.e.name === e.name)) continue;
    shown.push({ e, a });
  }
  if (!shown.length) return;

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const placed: { x: number; y: number; w: number }[] = [];
  for (const { e, a } of shown) {
    const here = tl.posAt(e.p);
    if (!here) continue;
    const ax = X(here.x);
    const ay = Y(here.y);
    if (ax < -60 || ay < -60 || ax > w + 60 || ay > h + 60) continue;
    const pieces = piecesOf(e, t, locale);
    const tw = fit(ctx, pieces, MAX_TEXT);
    const bw = 6 + ICON + 6 + tw + 9;
    const x = clampTo(ax - bw / 2, 4, w - bw - 4);
    let y = ay - 18 - H - RISE * easeOut(Math.min(1, a / LIFE));
    // (si se pisa con uno más nuevo, encima de él)
    for (let guard = 0; guard < placed.length; guard++) {
      const hit = placed.find((r) => x < r.x + r.w && x + bw > r.x && y < r.y + H + 3 && y + H + 3 > r.y);
      if (!hit) break;
      y = hit.y - H - 3;
    }
    placed.push({ x, y, w: bw });

    const alpha = Math.min(1, a / 0.12) * (a > LIFE - FADE ? Math.max(0, (LIFE - a) / FADE) : 1);
    const scale = a < POP ? 0.6 + 0.4 * easeBack(a / POP) : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x + bw / 2, y + H / 2);
    ctx.scale(scale, scale);
    ctx.translate(-bw / 2, -H / 2);
    ctx.beginPath();
    ctx.roundRect(0, 0, bw, H, H / 2);
    ctx.fillStyle = 'rgba(16, 14, 10, 0.86)';
    ctx.fill();
    ctx.strokeStyle = BORDER[e.kind];
    ctx.lineWidth = 1;
    ctx.stroke();
    drawIcon(ctx, e, 6, (H - ICON) / 2);
    let tx = 6 + ICON + 6;
    for (const pc of pieces) {
      ctx.font = pc.font;
      ctx.fillStyle = pc.color;
      ctx.fillText(pc.text, tx, H / 2 + 4.2);
      tx += ctx.measureText(pc.text).width;
    }
    ctx.restore();
  }
  ctx.restore();
}

const clampTo = (v: number, a: number, b: number) => Math.min(Math.max(a, b), Math.max(a, v));
