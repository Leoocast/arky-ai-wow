import { useEffect, useState } from 'react';
import Icon, { type IconName } from './Icon';

// Avisos cortos abajo de la ventana ("Copiado /way …", "Chat borrado" con "Deshacer"…). Se llaman desde cualquier sitio.

export interface ToastOptions {
  ms?: number;
  /** false = aviso de error (en rojo, sin icono). */
  ok?: boolean;
  /** Icono delante (por defecto, un check). */
  icon?: IconName;
  /** Parte en monoespaciada (un comando /way, por ejemplo). */
  code?: string;
  /** Botón dentro del aviso (por ejemplo, Deshacer). Al pulsarlo, el aviso se cierra. */
  action?: { label: string; onClick(): void };
}

interface ToastItem extends ToastOptions {
  id: number;
  text: string;
  leaving?: boolean;
}

type Listener = (t: ToastItem) => void;
const listeners = new Set<Listener>();
let nextId = 1;

export function toast(text: string, opts: ToastOptions = {}) {
  const item: ToastItem = { id: nextId++, text, ok: true, ms: 2200, ...opts };
  listeners.forEach((l) => l(item));
}

export function Toasts() {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = (id: number) => {
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, leaving: true } : x)));
    setTimeout(() => setItems((prev) => prev.filter((x) => x.id !== id)), 260);
  };

  useEffect(() => {
    const onToast: Listener = (t) => {
      // Como mucho 3 a la vez; el más antiguo se va.
      setItems((prev) => [...prev.slice(-2), t]);
      setTimeout(() => dismiss(t.id), t.ms);
    };
    listeners.add(onToast);
    return () => {
      listeners.delete(onToast);
    };
  }, []);

  return (
    <div className="toasts" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.leaving ? 'out' : ''} ${t.ok === false ? 'err' : ''}`}>
          {t.ok !== false ? <Icon name={t.icon ?? 'check'} className={t.icon ? 'muted-icon' : ''} /> : null}
          <span>{t.text}</span>
          {t.code ? <code>{t.code}</code> : null}
          {t.action ? (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                t.action!.onClick();
                dismiss(t.id);
              }}
            >
              {t.action.label}
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}
