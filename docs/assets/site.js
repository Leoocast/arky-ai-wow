// Web de Arky: vistas de la app a escala, mascotas vivas, la estrella del juego y apariciones al bajar.
(() => {
  const root = document.documentElement;
  root.classList.add('js');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Iconos de WoW: «?» dorado si no cargan (como en la app) ----------
  document.querySelectorAll('.ico img').forEach((img) => {
    const fail = () => img.parentElement.classList.add('err');
    if (img.complete && !img.naturalWidth) fail();
    else img.addEventListener('error', fail);
  });

  // ---------- Vistas de la app: la interfaz real (1280 × 800) a la escala de su hueco ----------
  // Cada .shot lleva --w/--h (tamaño de la ventana) y --cx/--cy/--cw/--ch (el recorte que se ve).
  // data-sm="x,y,w,h" cambia el recorte cuando el hueco es estrecho (móvil).
  const shots = [...document.querySelectorAll('.shot')];
  const crops = new Map(
    shots.map((s) => {
      const cs = getComputedStyle(s);
      const n = (k) => Number(cs.getPropertyValue(k)) || 0;
      return [s, { big: [n('--cx'), n('--cy'), n('--cw'), n('--ch')], sm: s.dataset.sm ? s.dataset.sm.split(',').map(Number) : null }];
    }),
  );
  const fit = (s) => {
    const view = s.querySelector('.shot-view');
    if (!view) return;
    const { big, sm } = crops.get(s);
    const narrow = sm && s.clientWidth < 560;
    const [x, y, w, h] = narrow ? sm : big;
    s.style.setProperty('--cx', x);
    s.style.setProperty('--cy', y);
    s.style.setProperty('--cw', w);
    s.style.setProperty('--ch', h);
    s.style.setProperty('--s', (view.clientWidth / w).toFixed(4));
  };
  const ro = new ResizeObserver((entries) => entries.forEach((e) => fit(e.target)));
  shots.forEach((s) => {
    fit(s);
    ro.observe(s);
  });

  // ---------- Mascotas: el mismo marcado que Companion.tsx, con el CSS de la app (companion.css) ----------
  const STAR = 'M12 1.8c.7 5.2 2.9 8.3 8.2 9.2-5.3.9-7.5 4-8.2 9.2-.7-5.2-2.9-8.3-8.2-9.2C9.1 10.1 11.3 7 12 1.8Z';
  const horn = (side) => `<svg class="pal-horn ${side}" viewBox="0 0 24 24"><path d="${STAR}"/></svg>`;
  document.querySelectorAll('.pal[data-pal]').forEach((p) => {
    const look = p.dataset.pal;
    if (look === 'tema' || look === 'boton') p.classList.add(`v-${look}`);
    if (p.dataset.mood) p.classList.add(...p.dataset.mood.split(' '));
    p.setAttribute('aria-hidden', 'true');
    p.innerHTML =
      '<div class="pal-bob"><div class="pal-hop">' +
      (look === 'tema' || look === 'boton' ? '<span class="pal-ring"></span>' : '') +
      horn('l') +
      horn('r') +
      '<div class="pal-body"></div>' +
      (look === 'boton' ? `<svg class="pal-emblem" viewBox="0 0 44 44"><g transform="translate(5.2 6.6) scale(1.4)"><path d="${STAR}"/></g></svg>` : '') +
      '<div class="pal-face"><span class="pal-eye l"><span class="pal-pupil"></span></span><span class="pal-eye r"><span class="pal-pupil"></span></span><span class="pal-blush l"></span><span class="pal-blush r"></span></div>' +
      (p.classList.contains('thinking') ? '<span class="pal-think"><i></i><i></i><i></i><i></i><i></i></span>' : '') +
      '<span class="pal-zz">z</span><span class="pal-dot"></span>' +
      '</div></div>';
  });

  // Miran hacia el ratón, parpadean y se duermen si no lo mueves (como el botón flotante). El de la cabecera es el
  // icono de la página: siempre despierto.
  const pets = [...document.querySelectorAll('.pal[data-pal]')].filter((p) => !p.classList.contains('thinking') && !p.closest('.brand'));
  let idle;
  const wake = () => {
    pets.forEach((p) => p.classList.remove('sleep'));
    clearTimeout(idle);
    idle = setTimeout(() => pets.forEach((p) => p.classList.add('sleep')), 12000);
  };
  wake();
  addEventListener('scroll', wake, { passive: true });
  addEventListener('pointermove', (e) => {
    wake();
    if (still) return;
    pets.forEach((p) => {
      const r = p.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const k = Math.min(1, d / 220) / d;
      p.style.setProperty('--lx', (dx * k).toFixed(2));
      p.style.setProperty('--ly', (dy * k).toFixed(2));
    });
  });
  const blink = () => {
    setTimeout(
      () => {
        if (!still && !document.hidden) {
          pets.forEach((p) => {
            if (p.classList.contains('sleep')) return;
            p.classList.add('blink');
            setTimeout(() => p.classList.remove('blink'), 140);
          });
        }
        blink();
      },
      2600 + Math.random() * 3200,
    );
  };
  blink();

  // Estilo de la mascota vestida y del botón (Moderno, Clásico o Juego), como en Ajustes
  document.querySelectorAll('[data-style-pick]').forEach((b) => {
    b.addEventListener('click', () => {
      const style = b.dataset.stylePick;
      document.querySelectorAll('[data-style-pick]').forEach((o) => o.setAttribute('aria-pressed', String(o === b)));
      document.querySelectorAll('.pets .pal.v-tema, .pets .pal.v-boton').forEach((p) => (p.dataset.style = style));
    });
  });

  // ---------- La estrella de la escena: un clic (o Alt+Q) abre la app de verdad encima del juego ----------
  // La demo es la app compilada (demo/), cargada la primera vez que se abre. En pantallas estrechas se abre a
  // pantalla completa. Se cierra con la X, Esc o Alt+Q, y también cuando la app pide ocultarse (su X o Esc).
  document.querySelectorAll('.stage[data-demo]').forEach((stage) => {
    const frame = stage.querySelector('.stage-app iframe');
    const hit = stage.querySelector('.star-hit');
    const close = stage.querySelector('.stage-close');
    const isOpen = () => stage.classList.contains('open');
    // Lo que se le pide a la demo antes de que termine de cargar: se le manda al cargar
    let loaded = false;
    let pending = null;
    const ask = (msg) => (loaded ? frame.contentWindow.postMessage(msg, '*') : (pending = msg));
    const set = (open, focus = true) => {
      if (open && !frame.getAttribute('src')) {
        frame.addEventListener(
          'load',
          () => {
            loaded = true;
            if (pending) frame.contentWindow.postMessage(pending, '*');
            pending = null;
            setTimeout(() => stage.classList.add('ready'), 350);
          },
          { once: true },
        );
        frame.src = stage.dataset.demo;
      }
      const full = open && (stage.clientWidth < 900 || innerHeight < 560);
      stage.classList.toggle('open', open);
      stage.classList.toggle('full', full);
      root.classList.toggle('demo-full', full);
      hit.setAttribute('aria-expanded', String(open));
      if (open) {
        fit(stage.querySelector('.shot'));
        if (focus) setTimeout(() => frame.focus({ preventScroll: true }), 60);
      }
    };
    hit.addEventListener('click', () => set(!isOpen()));
    close.addEventListener('click', () => {
      set(false);
      hit.focus();
    });
    // data-open-demo="market" o "replay" (con data-char, el personaje): la abre ya en el Mercado o en el repaso del
    // día. La primera vez va en el hash de la demo; si ya estaba cargada, se le pide con un mensaje (demo.js).
    document.querySelectorAll('[data-open-demo]').forEach((b) =>
      b.addEventListener('click', () => {
        const what = b.dataset.openDemo;
        const char = b.dataset.char || '';
        if (what && !frame.getAttribute('src')) stage.dataset.demo += `&open=${what}${char ? `&char=${char}` : ''}`;
        else if (what) ask({ arkyDemo: 'open', what, char });
        stage.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
        set(true);
      }),
    );
    // Abierta desde el principio (sin quitarle el teclado a la página). En pantallas estrechas se abriría a pantalla
    // completa, encima de todo: ahí se queda la estrella para abrirla.
    if (!(stage.clientWidth < 900 || innerHeight < 560)) set(true, false);
    addEventListener('message', (e) => {
      if (e.source === frame.contentWindow && e.data && e.data.arkyDemo === 'hide') {
        set(false);
        hit.focus();
      }
    });
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isOpen()) set(false);
      if (e.altKey && !e.ctrlKey && (e.key === 'q' || e.key === 'Q')) {
        e.preventDefault();
        set(!isOpen());
      }
    });
  });

  // ---------- El mini reproductor encima del juego (demo/video-mini.html, la ventana de la app) ----------
  // Lo que en la app hace Electron con la ventana: moverla, cambiar su tamaño, dejarla junto al botón (doble
  // clic en mover) y quitarla. «Volver al chat» abre la demo de arriba, que tiene el vídeo en su primer chat.
  document.querySelectorAll('.scene').forEach((scene) => {
    const box = scene.querySelector('[data-mini]');
    const frame = box?.querySelector('iframe');
    const again = scene.querySelector('.mini-again');
    if (!frame) return;
    let pos = { x: 0, y: 0 };
    let from = null;
    let width = null;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const place = (x, y) => {
      pos = {
        x: clamp(x, -box.offsetLeft, scene.clientWidth - box.offsetLeft - box.offsetWidth),
        y: clamp(y, -box.offsetTop, scene.clientHeight - box.offsetTop - box.offsetHeight),
      };
      box.style.setProperty('--mx', `${pos.x}px`);
      box.style.setProperty('--my', `${pos.y}px`);
    };
    addEventListener('message', (e) => {
      if (e.source !== frame.contentWindow || !e.data || !e.data.arkyMini) return;
      const m = e.data;
      if (m.arkyMini === 'dragStart') from = { ...pos };
      else if (m.arkyMini === 'dragMove' && from) place(from.x + m.dx, from.y + m.dy);
      else if (m.arkyMini === 'dragEnd') from = null;
      else if (m.arkyMini === 'dock') place(0, 0);
      else if (m.arkyMini === 'resizeStart') width = box.offsetWidth;
      else if (m.arkyMini === 'resizeMove' && width) {
        box.style.width = `${clamp(width + m.dx, scene.clientWidth * 0.22, scene.clientWidth * 0.7)}px`;
        place(pos.x, pos.y);
      } else if (m.arkyMini === 'resizeEnd') width = null;
      else if (m.arkyMini === 'restore') document.querySelector('[data-open-demo]')?.click();
      else if (m.arkyMini === 'close') {
        box.hidden = true;
        again.hidden = false;
      }
    });
    again.addEventListener('click', () => {
      box.hidden = false;
      again.hidden = true;
      place(0, 0);
    });
  });

  // ---------- Aparición al bajar ----------
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        io.unobserve(e.target);
      }),
    { rootMargin: '0px 0px -8% 0px' },
  );
  document.querySelectorAll('.reveal').forEach((el) => io.observe(el));
})();
