import { useState } from 'react';
import { iconUrl } from './wow';

interface Props {
  name: string | null | undefined;
  size?: 18 | 36 | 56;
  className?: string;
  alt?: string;
  /** Lo que se muestra si no hay icono o no carga (sin internet, nombre desconocido…). */
  fallback?: React.ReactNode;
}

export default function WowIcon({ name, size = 56, className, alt = '', fallback = null }: Props) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!name || failed === name) return <>{fallback}</>;
  return (
    <img
      className={className}
      src={iconUrl(name, size)}
      alt={alt}
      draggable={false}
      onError={() => setFailed(name)}
    />
  );
}

/** Icono de WoW en un marco de `px` píxeles; si no carga, se ve un «?» dorado. */
export function Ico({
  name,
  px = 36,
  className = '',
  alt = '',
  style,
}: {
  name: string | null | undefined;
  px?: number;
  className?: string;
  alt?: string;
  style?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const size = px > 36 ? 56 : px > 18 ? 36 : 18;
  const broken = !name || failed === name;
  return (
    <span
      className={`ico ${broken ? 'err' : ''} ${className}`}
      style={{ '--ico': `${px}px`, ...style } as React.CSSProperties}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      {broken ? null : (
        <img src={iconUrl(name, size)} alt="" draggable={false} decoding="async" onError={() => setFailed(name)} />
      )}
    </span>
  );
}
