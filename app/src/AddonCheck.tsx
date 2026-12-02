import { useEffect, useState } from 'react';
import { useT, type TKey } from './i18n';
import { daysSince } from './prices';
import type { ContextSummary, RecommendedAddon } from './types';

// Ajustes → addons de otros autores con los que Arky responde mejor (QuestieDB, Auctionator, uno de
// waypoints, OpenMap para el mapa del Diario y Spy para sus peleas). No son obligatorios: aquí se ve cuáles
// tienes, con su versión, y, si falta alguno, el enlace para instalarlo.

/** ¿La versión a es igual o más nueva que b? ("0.2.10" > "0.2.9") */
function atLeast(a: string | undefined, b: string) {
  const pa = String(a || '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0;
  }
  return true;
}

export default function AddonCheck({ game, wowPath }: { game?: ContextSummary; wowPath: string }) {
  const t = useT();
  const [list, setList] = useState<RecommendedAddon[] | null | undefined>(undefined);
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      setList(await window.arky.checkAddons());
    } finally {
      setChecking(false);
    }
  };

  // Se comprueba al abrir Ajustes y cada vez que cambia la carpeta de WoW o la versión del juego del personaje que
  // se ve (los addons que se recomiendan en Retail no son los de Forever).
  useEffect(() => {
    void check();
  }, [wowPath, game?.game]);

  // Si tiene personajes en varias versiones del juego, de cuál son estos.
  const games = new Set((game?.characters ?? []).map((c) => c.game || ''));
  const ofGame = games.size > 1 && game?.game ? game.game : '';

  // Lo que dice el juego (el addon de Arky), además de los archivos: si está instalado pero apagado.
  const gameNote = (a: RecommendedAddon): { text: string; warn?: boolean } | null => {
    if (!a.installed || !game?.available) return null;
    if (a.id === 'questie' && game.questieDB === false) return { text: t('addons.notActive'), warn: true };
    if (a.id === 'auctionator' && atLeast(game.addonVersion, '1.0.2')) {
      if (!game.auction) return { text: t('addons.notActive'), warn: true };
      if (!game.auction.count) return { text: t('addons.auctionEmpty') };
      const days = game.auction.newestAt ? daysSince(game.auction.newestAt) : null;
      const ago =
        days == null ? '' : `, ${days === 0 ? t('addons.scanToday') : days === 1 ? t('addons.scanYesterday') : t('addons.scanDays', { n: days })}`;
      return { text: t('addons.auctionPrices', { n: game.auction.count }) + ago };
    }
    return null;
  };

  return (
    <div className="addon-check">
      <div className="addon-check-head">
        <h3>{ofGame ? t('addons.titleGame', { game: ofGame }) : t('addons.title')}</h3>
        <button type="button" className="btn-secondary btn-small" onClick={check} disabled={checking}>
          {checking ? t('addons.checking') : t('addons.check')}
        </button>
      </div>
      <p className="hint">{t('addons.intro')}</p>
      {list === null ? <p className="hint warn-text">{t('addons.noWow')}</p> : null}
      {list
        ? list.map((a) => {
            const note = gameNote(a);
            const found = a.options.filter((o) => o.installed).map((o) => (o.version ? `${o.title} v${o.version}` : o.title));
            return (
              <div key={a.id} className="account addon-item">
                <div className="account-row">
                  <span className="account-dot" data-ok={a.installed && !note?.warn} />
                  <span className="account-text">
                    <strong>{t(`addons.${a.id}.name` as TKey)}</strong>
                    <span className="muted block">{t(`addons.${a.id}.purpose` as TKey)}</span>
                    <span className={`block addon-status ${a.installed ? 'ok' : ''}`}>
                      {a.installed ? t('addons.installed', { names: found.join(', ') }) : t('addons.missing')}
                    </span>
                    {note ? <span className={`block muted ${note.warn ? 'warn-text' : ''}`}>{note.text}</span> : null}
                  </span>
                </div>
                {!a.installed ? (
                  <div className="addon-links">
                    {a.options.map((o) => (
                      <a key={o.url} href={o.url} target="_blank" rel="noreferrer" className="btn-secondary btn-small">
                        {t('addons.install', { name: o.title })}
                      </a>
                    ))}
                    {a.id === 'questie' ? <span className="muted">{t('addons.questieVia')}</span> : null}
                  </div>
                ) : null}
              </div>
            );
          })
        : null}
    </div>
  );
}
