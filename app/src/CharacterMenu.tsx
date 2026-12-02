import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { Ico } from './WowIcon';
import { CLASS_FILE_COLORS } from './wow';
import { timeAgo, useT } from './i18n';
import type { CharacterOption } from './types';
import './characters.css';

interface Props {
  /** El retrato de la cabecera: el menú sale debajo y un clic en él no cuenta como «fuera». */
  anchor: HTMLElement;
  characters: CharacterOption[];
  current: string;
  onSelect(key: string): void;
  onClose(): void;
}

/** Desplegable del retrato: tus personajes, cada uno con sus chats. */
export default function CharacterMenu({ anchor, characters, current, onSelect, onClose }: Props) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [artFailed, setArtFailed] = useState<Set<string>>(() => new Set());

  // Se cierra al hacer clic fuera, con Esc, al perder el foco o al cambiar el tamaño de la ventana.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (ref.current?.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        anchor.focus();
        return;
      }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      // Flechas: de una opción a otra.
      const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
      if (!items.length) return;
      e.preventDefault();
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      const next = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length;
      items[i < 0 ? 0 : next].focus();
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('blur', onClose);
    window.addEventListener('resize', onClose);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('blur', onClose);
      window.removeEventListener('resize', onClose);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [anchor, onClose]);

  // Debajo del retrato, sin salirse de la ventana; crece desde el retrato. El foco, en el personaje que se ve.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const a = anchor.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const left = Math.max(6, Math.min(a.left, window.innerWidth - r.width - 6));
    const top = Math.max(6, Math.min(a.bottom + 8, window.innerHeight - r.height - 6));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.setProperty('--ox', `${a.left + a.width / 2 - left}px`);
    el.style.setProperty('--oy', '0px');
    el.querySelector<HTMLButtonElement>('button[aria-checked="true"]')?.focus({ preventScroll: true });
  }, [anchor]);

  // Si juegas a varias versiones del juego (WoW Forever y Retail), sus personajes van por separado, cada grupo con
  // su nombre. La lista ya llega en ese orden.
  const groups: { game: string; list: CharacterOption[] }[] = [];
  for (const c of characters) {
    const game = c.game || '';
    const last = groups[groups.length - 1];
    if (last && last.game === game) last.list.push(c);
    else groups.push({ game, list: [c] });
  }
  const grouped = groups.length > 1;

  const item = (c: CharacterOption) => {
    const on = c.key === current;
    const color = CLASS_FILE_COLORS[c.classFile] || '#7d8aa3';
    const art = c.portraitArt && !artFailed.has(c.portraitArt) ? c.portraitArt : null;
    const name = [c.name, c.surname].filter(Boolean).join(' ') || c.key;
    const hint = [c.level ? t('header.levelShort', { level: c.level }) : '', c.className, c.zone].filter(Boolean).join(', ');
    return (
      <button
        key={c.key}
        type="button"
        role="menuitemradio"
        aria-checked={on}
        className={`cm-item ${on ? 'on' : ''}`}
        style={{ '--cls': color } as React.CSSProperties}
        onClick={() => {
          if (!on) onSelect(c.key);
          onClose();
        }}
      >
        <span className="cm-portrait" aria-hidden>
          {art ? (
            <img
              src={`arkymap://t/${art}`}
              alt=""
              draggable={false}
              onError={() => setArtFailed((s) => new Set(s).add(art))}
            />
          ) : c.portrait || c.classIcon ? (
            <Ico name={c.portrait || c.classIcon} px={34} />
          ) : (
            <span className="cm-letter">{(c.className || c.name || '?').slice(0, 1)}</span>
          )}
        </span>
        <span className="menu-text">
          <span className="menu-label cm-name">
            <span className="cm-n">{name}</span>
            {c.last ? (
              <span className="cm-last" data-tip={t('header.lastPlayedTip')}>
                {t('header.lastPlayed')}
              </span>
            ) : null}
          </span>
          {hint ? <span className="menu-hint">{hint}</span> : null}
        </span>
        <span className="cm-side">
          {on ? <Icon name="check" className="cm-check" /> : null}
          {c.updatedAt ? <time>{timeAgo(t, c.updatedAt)}</time> : null}
        </span>
      </button>
    );
  };

  return (
    <div ref={ref} className="menu char-menu" role="menu" aria-label={t('header.characters')}>
      <div className="menu-title">{t('header.characters')}</div>
      {grouped
        ? groups.map((g) => (
            <div key={g.game} role="group" aria-label={g.game} className="cm-group">
              <div className="cm-game" aria-hidden>
                {g.game}
              </div>
              {g.list.map(item)}
            </div>
          ))
        : characters.map(item)}
    </div>
  );
}
