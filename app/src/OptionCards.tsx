import type { ReactNode } from 'react';
import type { Skin } from './types';

// Tarjetas seleccionables (un grupo de radios) de Ajustes: el tema, la mascota y su estilo en Apariencia, y el
// botón flotante en General. Cada una con una vista previa, su nombre y una línea. Con las flechas se pasa a la
// de al lado. Estilos en styles.css (.opt-cards) y, para los temas de WoW, en skins/wow.css.

export interface CardOption<T extends string> {
  id: T;
  title: string;
  hint?: string;
  preview: ReactNode;
}

interface Props<T extends string> {
  /** Nombre del grupo (para lectores de pantalla). */
  label: string;
  options: CardOption<T>[];
  value: T;
  onPick(v: T): void;
  /** Se ven atenuadas y no se pueden elegir (la opción no aplica ahora). */
  disabled?: boolean;
}

export default function OptionCards<T extends string>({ label, options, value, onPick, disabled = false }: Props<T>) {
  return (
    <div
      className="opt-cards"
      role="radiogroup"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onKeyDown={(e) => {
        const step = ({ ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>)[e.key];
        if (!step || disabled) return;
        e.preventDefault();
        const at = options.findIndex((o) => o.id === value);
        const next = options[(at + step + options.length) % options.length];
        onPick(next.id);
        e.currentTarget.querySelector<HTMLElement>(`[data-opt="${next.id}"]`)?.focus();
      }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          className="opt-card"
          data-opt={o.id}
          aria-checked={value === o.id}
          tabIndex={value === o.id ? 0 : -1}
          disabled={disabled}
          onClick={() => onPick(o.id)}
        >
          <span className="opt-pv">{o.preview}</span>
          <span className="opt-t">
            <b>{o.title}</b>
            {o.hint ? <small>{o.hint}</small> : null}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Miniatura de un tema: una ventanita con su marco, su título y un botón, con sus colores (sea cual sea el tema puesto). */
export function SkinSwatch({ skin }: { skin: Skin }) {
  return (
    <span className="skin-pv" data-pv={skin} aria-hidden>
      <i />
    </span>
  );
}
