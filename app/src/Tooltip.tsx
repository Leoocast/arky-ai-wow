import { useEffect } from 'react';

// Tooltip propio para toda la app: cualquier elemento con
// data-tip="texto" lo muestra al pasar el ratón. Sale al instante encima del elemento (debajo solo si
// arriba no cabe). Si ya había uno visible, se desliza hasta el nuevo; si no, aparece en su sitio.
// Con data-tip-color, la primera línea va en negrita y de ese color (nombre de un objeto según su calidad).

const MARGIN = 8;

export default function TooltipLayer() {
  useEffect(() => {
    const tip = document.createElement('div');
    tip.className = 'tip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    let cur: Element | null = null;

    const place = (el: Element) => {
      const r = el.getBoundingClientRect();
      const tw = tip.offsetWidth;
      const th = tip.offsetHeight;
      let x = r.left + r.width / 2 - tw / 2;
      x = Math.max(MARGIN, Math.min(x, window.innerWidth - tw - MARGIN));
      let y = r.top - th - 9;
      let below = false;
      if (y < MARGIN) {
        y = r.bottom + 9;
        below = true;
      }
      tip.style.setProperty('--x', `${Math.round(x)}px`);
      tip.style.setProperty('--y', `${Math.round(y)}px`);
      tip.style.setProperty('--ax', `${Math.max(10, Math.min(tw - 10, Math.round(r.left + r.width / 2 - x)))}px`);
      tip.classList.toggle('below', below);
    };

    const fill = (el: Element, text: string) => {
      const color = el.getAttribute('data-tip-color');
      tip.textContent = '';
      if (!color) {
        tip.textContent = text;
        return;
      }
      const [first, ...rest] = text.split('\n');
      const b = document.createElement('b');
      b.style.color = color;
      b.textContent = first;
      tip.appendChild(b);
      if (rest.length) tip.appendChild(document.createTextNode(`\n${rest.join('\n')}`));
    };

    const show = (el: Element) => {
      const text = el.getAttribute('data-tip');
      if (!text) {
        hide();
        return;
      }
      const wasOn = tip.classList.contains('on');
      cur = el;
      tip.className = `tip ${wasOn ? 'on' : 'jump'}`;
      fill(el, text);
      place(el);
      void tip.offsetWidth;
      tip.classList.remove('jump');
      tip.classList.add('on');
      watch.disconnect();
      watch.observe(el, { attributes: true, attributeFilter: ['data-tip'] });
    };

    const hide = () => {
      cur = null;
      tip.classList.remove('on');
      watch.disconnect();
    };

    // Si el texto cambia mientras se ve (por ejemplo "Copiar" → "¡Copiado!"), se vuelve a pintar.
    const watch = new MutationObserver(() => {
      if (cur) show(cur);
    });

    const onOver = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.('[data-tip]') ?? null;
      if (el === cur) return;
      if (el) show(el);
      else hide();
    };
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) hide();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };

    document.addEventListener('pointerover', onOver);
    document.addEventListener('mouseout', onOut);
    document.addEventListener('pointerdown', hide, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    window.addEventListener('blur', hide);
    return () => {
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('mouseout', onOut);
      document.removeEventListener('pointerdown', hide, true);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      window.removeEventListener('blur', hide);
      watch.disconnect();
      tip.remove();
    };
  }, []);

  return null;
}
