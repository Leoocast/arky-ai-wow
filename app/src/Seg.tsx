import { useLayoutEffect, useRef } from 'react';

// Selector segmentado con un "pulgar" que se desliza a la opción elegida (razonamiento, vistas…).

export interface SegOption<V extends string> {
  value: V;
  label: React.ReactNode;
  tip?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

interface Props<V extends string> {
  value: V | null;
  options: SegOption<V>[];
  onChange(v: V): void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
}

export default function Seg<V extends string>({ value, options, onChange, ariaLabel, className = '', disabled }: Props<V>) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const seg = ref.current;
    if (!seg) return;
    const place = () => {
      const on = seg.querySelector<HTMLElement>('[aria-checked="true"]');
      const thumb = seg.querySelector<HTMLElement>('.thumb');
      if (!thumb) return;
      if (!on) {
        thumb.style.opacity = '0';
        return;
      }
      thumb.style.opacity = '1';
      thumb.style.width = `${on.offsetWidth}px`;
      thumb.style.transform = `translateX(${on.offsetLeft - 2}px)`;
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(seg);
    return () => ro.disconnect();
  }, [value, options.length]);

  const move = (dir: 1 | -1) => {
    const enabled = options.filter((o) => !o.disabled);
    const i = enabled.findIndex((o) => o.value === value);
    const next = enabled[(i + dir + enabled.length) % enabled.length];
    if (next) onChange(next.value);
  };

  return (
    <div
      ref={ref}
      className={`seg ${className}`}
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        e.stopPropagation();
        move(e.key === 'ArrowRight' ? 1 : -1);
      }}
    >
      <span className="thumb" aria-hidden />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          aria-label={o.ariaLabel}
          tabIndex={value === o.value ? 0 : -1}
          disabled={disabled || o.disabled}
          data-tip={o.tip}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
