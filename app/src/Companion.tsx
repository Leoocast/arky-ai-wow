import { useEffect, useRef, useSyncExternalStore } from 'react';
import { reducedMotion } from './motion';
import { currentMascot, subscribeMascot } from './skin';
import type { Mascot, Skin } from './types';

// El compañero de Arky AI (el mismo del botón flotante; estilos en electron/companion.css).
// Por defecto los ojos siguen al ratón dentro de la ventana y parpadea de vez en cuando; al pasarle el
// ratón se pone feliz. `size` escala todo el dibujo (el diseño base mide 44 px).
//
// Como avatar de las respuestas: `mood` pone la cara (y un accesorio) de lo que está haciendo: pensando
// (nubecita), buscando en internet (lupa), escribiendo (lápiz), guardando en memoria (estrellitas),
// listo (saltito feliz al terminar) o error (carita triste). `still` lo deja quieto.
//
// Cómo se ve (Ajustes → Apariencia → Mascota) sale de la opción guardada (skin.ts), o de `variant` si se le pasa: la de
// siempre, vestida o un botón sin cara; y con qué estilo (data-style: el del tema o el que se elija aparte). «Oculta» la quita
// del chat (styles.css, con <html data-mascot>) y del botón flotante; donde se pinte igualmente, se ve la de siempre.

const STAR = 'M12 1.8c.7 5.2 2.9 8.3 8.2 9.2-5.3.9-7.5 4-8.2 9.2-.7-5.2-2.9-8.3-8.2-9.2C9.1 10.1 11.3 7 12 1.8Z';
const LOOK_RANGE = 220; // a esta distancia (px) o más, mira del todo hacia ese lado

export type CompanionMood = 'idle' | 'thinking' | 'searching' | 'writing' | 'remember' | 'done' | 'sad';

// Listo y memoria usan la cara feliz (ojitos ^ ^ y saltito).
const HAPPY: CompanionMood[] = ['remember', 'done'];

interface Props {
  size?: number;
  className?: string;
  mood?: CompanionMood;
  /** Sin animaciones ni seguir al ratón. */
  still?: boolean;
  /** Cómo se ve; sin él, la opción de Ajustes. */
  variant?: Mascot;
  /** Con qué estilo se viste; sin él, el de Ajustes (o el del tema). */
  skinStyle?: Skin;
}

export default function Companion({ size = 44, className = '', mood = 'idle', still = false, variant, skinStyle }: Props) {
  const current = useSyncExternalStore(subscribeMascot, currentMascot);
  const look = variant ?? current.mascot;
  const ref = useRef<HTMLDivElement>(null);
  const moodRef = useRef(mood);
  moodRef.current = mood;

  useEffect(() => {
    const el = ref.current;
    if (!el || still) return;
    let alive = true;
    let timer = 0;

    // Con una cara puesta (pensando, buscando…) los ojos ya se mueven solos: no siguen al ratón.
    const onMove = (e: PointerEvent) => {
      if (reducedMotion() || moodRef.current !== 'idle') return;
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / LOOK_RANGE);
      el.style.setProperty('--lx', ((dx / d) * k).toFixed(2));
      el.style.setProperty('--ly', ((dy / d) * k).toFixed(2));
    };

    const blink = (then?: () => void) => {
      el.classList.add('blink');
      setTimeout(() => {
        el.classList.remove('blink');
        if (then) setTimeout(then, 140);
      }, 120);
    };
    const schedule = () => {
      timer = window.setTimeout(() => {
        if (!alive) return;
        if (!reducedMotion()) {
          if (Math.random() < 0.2) blink(() => blink());
          else blink();
        }
        schedule();
      }, 2200 + Math.random() * 3800);
    };

    window.addEventListener('pointermove', onMove);
    schedule();
    return () => {
      alive = false;
      clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
    };
  }, [still]);

  // Al cambiar de cara, los ojos vuelven al centro (la cara pone su propio movimiento).
  useEffect(() => {
    if (mood !== 'idle') {
      ref.current?.style.setProperty('--lx', '0');
      ref.current?.style.setProperty('--ly', '0');
    }
  }, [mood]);

  const classes = ['pal', look === 'tema' || look === 'boton' ? `v-${look}` : '', className, mood !== 'idle' ? mood : '', HAPPY.includes(mood) ? 'happy' : '', still ? 'still' : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div ref={ref} className={classes} data-style={skinStyle ?? current.style} style={{ zoom: size / 44 }} aria-hidden>
      <div className="pal-bob">
        <div className="pal-hop">
          {look === 'tema' || look === 'boton' ? <span className="pal-ring" /> : null}
          <svg className="pal-horn l" viewBox="0 0 24 24">
            <path d={STAR} />
          </svg>
          <svg className="pal-horn r" viewBox="0 0 24 24">
            <path d={STAR} />
          </svg>
          <div className="pal-body" />
          {look === 'boton' ? (
            <svg className="pal-emblem" viewBox="0 0 44 44">
              <g transform="translate(5.2 6.6) scale(1.4)">
                <path d={STAR} />
              </g>
            </svg>
          ) : null}
          <div className="pal-face">
            <span className="pal-eye l">
              <span className="pal-pupil" />
            </span>
            <span className="pal-eye r">
              <span className="pal-pupil" />
            </span>
            <span className="pal-blush l" />
            <span className="pal-blush r" />
          </div>
          {mood === 'thinking' ? (
            <span className="pal-think">
              <i />
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : null}
          {mood === 'searching' ? (
            <svg className="pal-lens" viewBox="0 0 24 24">
              <circle cx="10" cy="10" r="6.5" />
              <path d="M15 15l6 6" fill="none" />
            </svg>
          ) : null}
          {mood === 'writing' ? (
            <svg className="pal-pencil" viewBox="0 0 24 24">
              <path d="M4 20l1.2-4.6L16.4 4.2a2 2 0 0 1 2.8 0l.6.6a2 2 0 0 1 0 2.8L8.6 18.8Z" fill="#f2c94c" stroke="#1b2133" strokeWidth="1.4" />
              <path d="M4 20l1.2-4.6 3.4 3.4Z" fill="#f5deb3" stroke="#1b2133" strokeWidth="1.2" />
              <path d="M14.6 6l3.4 3.4" stroke="#1b2133" strokeWidth="1.2" />
            </svg>
          ) : null}
          {mood === 'remember' ? (
            <span className="pal-sparks">
              <svg viewBox="0 0 24 24">
                <path d={STAR} />
              </svg>
              <svg viewBox="0 0 24 24">
                <path d={STAR} />
              </svg>
              <svg viewBox="0 0 24 24">
                <path d={STAR} />
              </svg>
            </span>
          ) : null}
          {mood === 'sad' ? <span className="pal-sweat" /> : null}
        </div>
      </div>
    </div>
  );
}
