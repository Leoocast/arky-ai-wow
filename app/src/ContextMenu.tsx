import { useEffect, useLayoutEffect, useRef } from 'react';
import Icon, { type IconName } from './Icon';

export interface MenuItem {
  label: string;
  /** Texto pequeño bajo la opción. */
  hint?: string;
  icon?: IconName;
  disabled?: boolean;
  /** Línea separadora antes de esta opción. */
  separator?: boolean;
  onSelect(): void;
}

interface Props {
  x: number;
  y: number;
  /** Título pequeño arriba (por ejemplo, el nombre de la misión). */
  title?: string;
  items: MenuItem[];
  onClose(): void;
}

/** Menú de clic derecho: se cierra al hacer clic fuera, con Esc, al desplazar o al perder el foco. */
export default function ContextMenu({ x, y, title, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: Event) => {
      if (e.type === 'mousedown' && ref.current?.contains(e.target as Node)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('scroll', close, true);
    window.addEventListener('blur', close);
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('scroll', close, true);
      window.removeEventListener('blur', close);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  // Que no se salga de la ventana; la animación crece desde el punto del clic.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const left = Math.max(6, Math.min(x, window.innerWidth - r.width - 6));
    const top = Math.max(6, Math.min(y, window.innerHeight - r.height - 6));
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
    el.style.setProperty('--ox', `${x - left}px`);
    el.style.setProperty('--oy', `${y - top}px`);
  }, [x, y]);

  return (
    <div ref={ref} className="menu" role="menu" style={{ left: x, top: y }}>
      {title ? <div className="menu-title">{title}</div> : null}
      {items.map((it) => (
        <div key={it.label} className="menu-entry">
          {it.separator ? <hr /> : null}
          <button
            type="button"
            role="menuitem"
            disabled={it.disabled}
            onClick={() => {
              it.onSelect();
              onClose();
            }}
          >
            <span className="mi">{it.icon ? <Icon name={it.icon} /> : null}</span>
            <span className="menu-text">
              <span className="menu-label">{it.label}</span>
              {it.hint ? <span className="menu-hint">{it.hint}</span> : null}
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
