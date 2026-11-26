import { useT, type T } from './i18n';

// Precios del juego: monedas de oro, plata y cobre, y hace cuánto los vio Auctionator.

/** "visto hoy", "visto ayer" o "hace 3 d". */
export function agoDays(t: T, days: number) {
  if (days <= 0) return t('inv.seenToday');
  if (days === 1) return t('inv.seenYesterday');
  return t('inv.seenDays', { n: days });
}

/** Días desde una fecha (medianoche del día en que Auctionator vio el precio) hasta hoy. */
export function daysSince(ms: number) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((today.getTime() - ms) / 86400000));
}

/** Monedas como en el juego: cada cantidad con su moneda de oro, plata o cobre. */
export function Coins({ copper }: { copper: number }) {
  const t = useT();
  const g = Math.floor(copper / 10000);
  const s = Math.floor((copper % 10000) / 100);
  const c = copper % 100;
  const parts: [number, 'gold' | 'silver' | 'copper', string][] = [];
  if (g) parts.push([g, 'gold', t('inv.coinGold')]);
  if (s) parts.push([s, 'silver', t('inv.coinSilver')]);
  if (c || (!g && !s)) parts.push([c, 'copper', t('inv.coinCopper')]);
  // Los lectores de pantalla leen "1 oro 20 plata"; las monedas son solo dibujo.
  return (
    <span className="coins" aria-label={parts.map(([n, , word]) => `${n} ${word}`).join(' ')}>
      {parts.map(([n, kind]) => (
        <span key={kind} aria-hidden="true">
          {n}
          <i className={`coin ${kind}`} />
        </span>
      ))}
    </span>
  );
}
