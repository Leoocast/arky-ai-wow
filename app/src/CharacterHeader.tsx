import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icon from './Icon';
import { Ico } from './WowIcon';
import { CLASS_FILE_COLORS } from './wow';
import { formatClock, timeAgo, useLang, useT, type TKey } from './i18n';
import { toast } from './toast';
import { replayClass } from './motion';
import CharacterMenu from './CharacterMenu';
import type { ContextState } from './types';

interface Props {
  ctx: ContextState | null;
  onOpenSettings(): void;
  onRefresh(): Promise<void>;
  /** Ver otro personaje (con sus chats). */
  onSelectCharacter(key: string): Promise<void>;
}

const INSTANCES = ['party', 'raid', 'pvp', 'arena', 'scenario'];

export default function CharacterHeader({ ctx, onOpenSettings, onRefresh, onSelectCharacter }: Props) {
  const t = useT();
  const lang = useLang();
  const [loading, setLoading] = useState(false);
  const game = ctx?.useGameContext && ctx.summary.available ? ctx.summary : null;
  const gc = game?.character;
  // El desplegable del retrato: tus personajes.
  const portraitRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const characters = game?.characters ?? [];
  // Elegido en el desplegable sin ser con el que se juega: sus datos son de la última vez.
  const away = game?.latest === false;
  const lastChar = away ? characters.find((c) => c.last) : null;
  const lastName = lastChar ? [lastChar.name, lastChar.surname].filter(Boolean).join(' ') : '';
  const when = (ms?: number) =>
    ms ? new Date(ms).toLocaleString(lang, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : '';
  // El retrato nuevo, recortado del juego (addon 1.0.6); si no carga, el icono de siempre.
  const [artFailed, setArtFailed] = useState<string | null>(null);
  const art = gc?.portraitArt && artFailed !== gc.portraitArt ? gc.portraitArt : null;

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

  // Tiempo jugado en total (/played, addon 1.0.9), en días y horas.
  const played = gc?.played || 0;
  const playedMin = Math.floor(played / 60);
  const playedText = !played
    ? ''
    : playedMin >= 1440
      ? t('header.playedDays', { d: Math.floor(playedMin / 1440), h: Math.floor(playedMin / 60) % 24 })
      : playedMin >= 60
        ? t('header.playedHours', { h: Math.floor(playedMin / 60), m: playedMin % 60 })
        : t('header.playedMinutes', { m: playedMin });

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
        ref={portraitRef}
        type="button"
        className="portrait"
        style={{ '--cls': classColor } as React.CSSProperties}
        onClick={() => (characters.length ? setMenuOpen((o) => !o) : onOpenSettings())}
        aria-haspopup={characters.length ? 'menu' : undefined}
        aria-expanded={characters.length ? menuOpen : undefined}
        data-tip={menuOpen ? undefined : gc ? `${avatarTip}\n${t('header.switchCharacter')}` : avatarTip}
      >
        {art ? (
          <span className="ico portrait-art" aria-hidden style={{ '--ico': '46px' } as React.CSSProperties}>
            <img src={`arkymap://t/${art}`} alt="" draggable={false} onError={() => setArtFailed(art)} />
          </span>
        ) : gc?.portrait || classIcon ? (
          <Ico name={gc?.portrait || classIcon} px={46} />
        ) : (
          <span className="portrait-letter">{(className || '?').slice(0, 1)}</span>
        )}
        {(art || gc?.portrait) && classIcon ? (
          <span className="cls-badge" data-tip={className}>
            <Ico name={classIcon} px={20} />
          </span>
        ) : null}
        {/* Solo en el tema «Juego»: el nivel en el círculo del marco del jugador */}
        {level ? <span className="portrait-lvl">{level}</span> : null}
      </button>

      <div className="char-info">
        <div className="line1">
          {characters.length ? (
            <button
              type="button"
              className="pname-btn"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              data-tip={menuOpen ? undefined : t('header.switchCharacter')}
              onClick={() => setMenuOpen((o) => !o)}
            >
              <span className="pname">{name || t('header.yourCharacter')}</span>
              <Icon name="chev" />
            </button>
          ) : (
            <span className="pname">{name || t('header.yourCharacter')}</span>
          )}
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
          {game ? (
            <button
              type="button"
              className="refresh"
              onClick={refresh}
              data-tip={`${t('header.refresh')}\n${
                away ? t('header.awaySyncTip', { when: when(game.updatedAt) }) : t('header.syncTip', { time: formatClock(lang, game.updatedAt) })
              }`}
            >
              <Icon name="refresh" />
              <span className="ago">{timeAgo(t, game.updatedAt)}</span>
            </button>
          ) : null}
        </div>

        {zone || gc ? (
          <div className="badges">
            {away ? (
              <span
                className="b away"
                data-tip={t('header.awayTip', { name: lastName || t('header.anotherCharacter'), when: when(game?.updatedAt) })}
              >
                {t('header.away')}
              </span>
            ) : null}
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

      {/* Experiencia: debajo de todo, desde el nombre hasta el borde derecho (también bajo el tiempo jugado) */}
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

      {game && playedText ? (
        <span
          className="played"
          data-tip={t('header.playedTip', { hours: num(Math.floor(played / 3600)), when: when(game.updatedAt) })}
        >
          <Icon name="clock" />
          {playedText}
        </span>
      ) : null}

      {menuOpen && portraitRef.current && characters.length
        ? createPortal(
            <CharacterMenu
              anchor={portraitRef.current}
              characters={characters}
              current={game?.charKey || ''}
              onSelect={(key) => {
                onSelectCharacter(key);
              }}
              onClose={closeMenu}
            />,
            document.body,
          )
        : null}
    </section>
  );
}
