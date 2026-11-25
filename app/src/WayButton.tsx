import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useT } from './i18n';
import { toast } from './toast';

// Copiar un comando /way para pegarlo en el chat de WoW (EllesmereUI o TomTom ponen la flecha).

/** Botón cuadrado de copiar: el icono pasa a ✓ un momento al copiar. */
export function CopyButton({
  text,
  tip,
  label,
  onCopy,
}: {
  text: string;
  tip: string;
  label?: string;
  /** Copia de otra forma (por defecto, como comando /way). */
  onCopy?: () => Promise<boolean>;
}) {
  const t = useT();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(timer);
  }, [done]);

  return (
    <button
      type="button"
      className={`copy ${done ? 'done' : ''}`}
      data-tip={done ? t('panel.copied') : tip}
      aria-label={label || tip}
      onClick={async (e) => {
        e.stopPropagation();
        const ok = onCopy ? await onCopy() : await window.arky.copyWay(text);
        if (ok) {
          setDone(true);
          if (!onCopy) toast(t('way.copied').replace(/^✓\s*/, ''), { code: text });
        } else toast(t('way.failed'), { ok: false });
      }}
    >
      <Icon name="copy" className="cp" />
      <Icon name="check" className="ok" />
    </button>
  );
}

/** Bloque con el comando /way y su botón de copiar (en las respuestas de Arky AI). */
export default function WayBlock({ command }: { command: string }) {
  const t = useT();
  return (
    <span className="way" data-tip={t('way.howTo')}>
      <code>{command}</code>
      <CopyButton text={command} tip={t('panel.copyWay')} />
    </span>
  );
}

/** ¿Es un comando /way de una sola línea? */
export const isWayCommand = (text: string) => /^\/way\s+\S/i.test(text.trim()) && !/[\r\n]/.test(text.trim());
