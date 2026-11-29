import { useState } from 'react';
import Icon from './Icon';
import { Ico } from './WowIcon';
import { CLASS_FILE_COLORS } from './wow';
import { formatClock, timeAgo, useLang, useT, type TKey } from './i18n';
import { toast } from './toast';
import { replayClass } from './motion';
import type { ContextState } from './types';

interface Props {
  ctx: ContextState | null;
  onOpenSettings(): void;
  onRefresh(): Promise<void>;
}

const INSTANCES = ['party', 'raid', 'pvp', 'arena', 'scenario'];

export default function CharacterHeader({ ctx, onOpenSettings, onRefresh }: Props) {
  const t = useT();
  const lang = useLang();
  const [loading, setLoading] = useState(false);
  const game = ctx?.useGameContext && ctx.summary.available ? ctx.summary : null;
  const gc = game?.character;

  // El personaje sale solo del addon (ya en el idioma del cliente de WoW). Sin addon no hay cabecera:
  // el aviso de instalarlo va en el chat.
  const name = [gc?.name, gc?.surname].filter(Boolean).join(' ');
  const className = gc?.className || '';
  const faction = gc?.faction || '';
  const isAlliance = /alian|allian/.test(faction.toLowerCase());
  const race = gc?.race || '';
  const level = gc ? String(gc.level) : '';
  const zone = gc?.zone || '';
  const subzone = gc && gc.subzone && gc.subzone !== gc.zone ? gc.subzone : '';
  const continent = gc?.continent && gc.continent !== gc.zone ? gc.continent : '';

  const classFile = gc?.classFile || '';
  const classColor = CLASS_FILE_COLORS[classFile] || '#7d8aa3';
  const classIcon = classFile ? `classicon_${classFile.toLowerCase()}` : null;

  const avatarTip = [name, [race, className].filter(Boolean).join(' ')].filter(Boolean).join('\n') || t('header.character');

  // Barra de experiencia (solo con datos del addon y por debajo del nivel máximo).
  const xpMax = gc?.xpMax || 0;
  const xp = Math.min(gc?.xp || 0, xpMax);
  const rested = gc?.rested || 0;
  const pct = xpMax ? Math.round((xp / xpMax) * 100) : 0;
  const restPct = xpMax ? Math.min(100, ((xp + rested) / xpMax) * 100) : 0;
  const num = (n: number) => n.toLocaleString(lang === 'es' ? 'es-ES' : 'en-US');

  const refresh = async (e: React.MouseEvent<HTMLButtonElement>) => {
    replayClass(e.currentTarget, 'spin');
    setLoading(true);
    await Promise.all([onRefresh(), new Promise((r) => setTimeout(r, 450))]);
    setLoading(false);
    toast(t('header.refreshed'), { ms: 1800 });
  };

  // Sin personaje del juego solo se enseña si el addon está y falta que mande datos (con su aviso).
  // Sin addon (o con los datos del juego apagados) no hay nada que enseñar.
  if (!gc && !(ctx?.useGameContext && ctx.addon.installedVersion)) return null;

  return (
    <section className={`char ${loading ? 'loading' : ''}`} aria-label={t('header.character')}>
      <button
        type="button"
        className="portrait"
        style={{ '--cls': classColor } as React.CSSProperties}
        onClick={onOpenSettings}
        data-tip={gc ? `${avatarTip}\n${t('header.fromGame')}` : avatarTip}
      >
        {gc?.portrait || classIcon ? (
          <Ico name={gc?.portrait || classIcon} px={46} />
        ) : (
          <span className="portrait-letter">{(className || '?').slice(0, 1)}</span>
        )}
        {gc?.portrait && classIcon ? (
          <span className="cls-badge" data-tip={className}>
            <Ico name={classIcon} px={20} />
          </span>
        ) : null}
        {/* Solo en el tema «Juego»: el nivel en el círculo del marco del jugador */}
        {level ? <span className="portrait-lvl">{level}</span> : null}
      </button>

      <div className="char-info">
        <div className="line1">
          <span className="pname">{name || t('header.yourCharacter')}</span>
          {level ? (
            <span className="lvl" data-tip={t('header.level')}>
              {t('header.levelShort', { level })}
            </span>
          ) : null}
          {className ? (
            <span className="cls" style={{ color: classColor }} data-tip={t('header.class')}>
              {className}
            </span>
          ) : null}
          {faction ? (
            <span className={`fac ${isAlliance ? 'alliance' : ''}`} data-tip={t('header.faction')}>
              {faction}
            </span>
          ) : null}
        </div>

        {zone || gc ? (
          <div className="badges">
            {continent ? (
              <span className="b zone" data-tip={t('header.continent')}>
                <Icon name="pin" />
                {continent}
              </span>
            ) : null}
            {zone ? (
              <span className={`b ${continent ? '' : 'zone'}`} data-tip={t('header.zone')}>
                {continent ? null : <Icon name="pin" />}
                {zone}
              </span>
            ) : null}
            {subzone ? (
              <span className="b" data-tip={t('header.subzone')}>
                {subzone}
              </span>
            ) : null}
            {gc?.x != null && gc.y != null ? (
              <span className="b mono" data-tip={t('header.coords')}>
                {gc.x}, {gc.y}
              </span>
            ) : null}
            {gc?.instance ? (
              <span className="b warn" data-tip={t('header.instanceTip')}>
                {INSTANCES.includes(gc.instance) ? t(`header.instance.${gc.instance}` as TKey) : gc.instance}
              </span>
            ) : null}
            {gc?.resting ? (
              <span className="b rest" data-tip={t('header.restingTip')}>
                <span className="z" aria-hidden>
                  z<sup>z</sup>
                </span>
                {t('header.resting')}
              </span>
            ) : null}
          </div>
        ) : null}

        {ctx?.useGameContext && !game ? (
          <div className="badges">
            <button type="button" className="b warn as-btn" onClick={onOpenSettings}>
              {t('header.addonNoData')}
            </button>
          </div>
        ) : null}
      </div>

      {/* Experiencia: debajo de todo, desde el nombre hasta el borde derecho (también bajo «hace X min») */}
      {xpMax ? (
        <div
          className="xp"
          role="progressbar"
          aria-label={t('header.xp', { cur: num(xp), max: num(xpMax), pct })}
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          data-tip={[
            t('header.xp', { cur: num(xp), max: num(xpMax), pct }),
            rested ? t('header.xpRested', { rested: num(rested) }) : '',
          ]
            .filter(Boolean)
            .join('\n')}
        >
          {rested ? <div className="xp-rest" style={{ width: `${restPct}%` }} /> : null}
          <div className="xp-fill" style={{ width: `${pct}%` }} />
        </div>
      ) : null}

      {game ? (
        <button
          type="button"
          className="refresh"
          onClick={refresh}
          data-tip={`${t('header.refresh')}\n${t('header.syncTip', { time: formatClock(lang, game.updatedAt) })}`}
        >
          <Icon name="refresh" />
          <span className="ago">{timeAgo(t, game.updatedAt)}</span>
        </button>
      ) : null}
    </section>
  );
}
