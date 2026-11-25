// Animaciones hechas a mano (las que no se pueden con CSS solo).

/** ¿Sin animaciones? (opción de Ajustes o la del sistema) */
export const reducedMotion = () =>
  document.documentElement.classList.contains('rm') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * El icono de un elemento del panel "vuela" hasta el cuadro de texto al adjuntarlo.
 * Llama a `done` al terminar (o enseguida si no hay nada que animar).
 */
export function flyToComposer(fromEl: Element | null, done: () => void) {
  const target = document.querySelector('.composer');
  const src = fromEl?.querySelector('img') ?? fromEl;
  if (!src || !target || reducedMotion()) {
    done();
    return;
  }
  const r = src.getBoundingClientRect();
  const row = document.querySelector('.composer .attach-row');
  const last = row?.lastElementChild?.getBoundingClientRect();
  const t = target.getBoundingClientRect();
  const tx = last ? last.right + 8 : t.left + 14;
  const ty = last ? last.top : t.top + 10;

  const ghost = src.cloneNode(true) as HTMLElement;
  ghost.style.cssText = `position:fixed;z-index:300;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;pointer-events:none;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.6);margin:0`;
  document.body.appendChild(ghost);
  const dx = tx - r.left;
  const dy = ty - r.top;
  const anim = ghost.animate(
    [
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px) scale(.9)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${dx}px,${dy}px) scale(.5)`, opacity: 0.2 },
    ],
    { duration: 560, easing: 'cubic-bezier(.5,0,.3,1)' },
  );
  anim.onfinish = () => {
    ghost.remove();
    done();
  };
}

/**
 * Arrastre horizontal (divisores): llama a `onMove` con los píxeles movidos desde el inicio y a `onEnd`
 * al soltar. Escucha en toda la ventana porque el ratón sale enseguida del divisor.
 */
export function startDrag(e: React.PointerEvent, onMove: (dx: number) => void, onEnd: () => void) {
  if (e.button !== 0) return;
  e.preventDefault();
  const startX = e.clientX;
  const move = (ev: PointerEvent) => onMove(ev.clientX - startX);
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    window.removeEventListener('blur', up);
    onEnd();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
  window.addEventListener('blur', up);
}

/** Vuelve a lanzar una animación CSS quitando y poniendo la clase. */
export function replayClass(el: Element | null, cls: string) {
  if (!el) return;
  el.classList.remove(cls);
  void (el as HTMLElement).offsetWidth;
  el.classList.add(cls);
}
