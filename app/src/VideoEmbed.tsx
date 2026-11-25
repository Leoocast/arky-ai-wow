import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Icon from './Icon';
import { useT } from './i18n';

// Vídeos de YouTube incrustados en las respuestas de Arky AI.
// Primero se muestra la miniatura (ligera); el reproductor solo se carga al pulsar.
// A la derecha de cada vídeo: minimizar (sigue sonando en un mini reproductor junto al compañero
// flotante, ver electron/video-mini.cjs) y quitar (se queda una línea para volver a mostrarlo).

const YT_ID = /^[A-Za-z0-9_-]{11}$/;

/** Saca el id de un enlace de YouTube (watch, youtu.be, shorts, embed, live). null si no es de YouTube. */
export function youtubeId(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = url.pathname.split('/')[1] || null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else {
      const m = /^\/(shorts|embed|live|v)\/([^/?#]+)/.exec(url.pathname);
      if (m) id = m[2];
    }
  }
  return id && YT_ID.test(id) ? id : null;
}

/** Segundo de inicio si el enlace lo trae (t=90, t=1m30s, start=90). */
function startSeconds(href: string): number {
  try {
    const u = new URL(href);
    const t = u.searchParams.get('t') || u.searchParams.get('start') || '';
    if (/^\d+$/.test(t)) return Number(t);
    const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(t);
    return m ? Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0) : 0;
  } catch {
    return 0;
  }
}

/** Vídeos de YouTube que aparecen en un texto en Markdown (sin repetir, como mucho 3). */
export function findVideos(markdown: string): { id: string; href: string }[] {
  const out: { id: string; href: string }[] = [];
  const seen = new Set<string>();
  for (const m of markdown.matchAll(/https?:\/\/[^\s)<>\]"']+/g)) {
    const href = m[0].replace(/[.,;:!?]+$/, '');
    const id = youtubeId(href);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push({ id, href });
    }
    if (out.length >= 3) break;
  }
  return out;
}

// ---------- Estado compartido de los vídeos ----------

const YT_ORIGIN = 'https://www.youtube-nocookie.com';

// Qué vídeo del chat está minimizado junto al compañero (lo decide el proceso principal: solo uno).
let miniSlot: string | null = null;
const miniListeners = new Set<() => void>();
// Vídeos quitados de la pantalla (hasta cerrar Arky AI; al cambiar de chat y volver siguen quitados).
const hiddenSlots = new Set<string>();
// Cada vídeo del chat a la vista escucha cuándo le devuelven el vídeo del mini reproductor.
const restoreHandlers = new Map<string, (t: number) => void>();
let pendingRestore: { slot: string; t: number } | null = null;
let wired = false;

function setMiniSlot(slot: string | null) {
  miniSlot = slot;
  miniListeners.forEach((l) => l());
}

function wire() {
  if (wired || !window.arky?.onVideoMini) return;
  wired = true;
  window.arky.onVideoMini(setMiniSlot);
  window.arky.onVideoRestore(({ slot, t }) => {
    const h = restoreHandlers.get(slot);
    if (h) h(t);
    // Si ese chat no está abierto, el vídeo vuelve a sonar cuando se abra.
    else pendingRestore = { slot, t };
  });
  // Por si la interfaz se recargó con un vídeo ya minimizado.
  void window.arky.videoMiniSlot().then(setMiniSlot);
}

function useMiniSlot(): string | null {
  wire();
  return useSyncExternalStore(
    (l) => {
      miniListeners.add(l);
      return () => miniListeners.delete(l);
    },
    () => miniSlot,
  );
}

/** Por dónde va un reproductor de YouTube (pide que avise con enablejsapi=1 y "listening"). */
function useYoutubeTime(frame: React.RefObject<HTMLIFrameElement | null>, active: boolean, from: number) {
  const time = useRef(from);
  useEffect(() => {
    time.current = from;
    if (!active) return;
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YT_ORIGIN || e.source !== frame.current?.contentWindow) return;
      try {
        const data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
        const t = data?.info?.currentTime;
        if (typeof t === 'number' && Number.isFinite(t)) time.current = t;
      } catch {
        // mensaje que no es del reproductor
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frame, active, from]);
  const listen = () => {
    const post = () =>
      frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT_ORIGIN);
    post();
    setTimeout(post, 1000);
  };
  return { time, listen };
}

// ---------- Vídeo ----------

function Rail({ children }: { children: React.ReactNode }) {
  return <div className="v-rail">{children}</div>;
}

function RailButton({ icon, tip, danger, onClick }: { icon: 'pip' | 'x' | 'expand'; tip: string; danger?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`v-btn ${danger ? 'danger' : ''}`}
      aria-label={tip}
      data-tip={tip}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <Icon name={icon} />
    </button>
  );
}

/** @param slot  qué vídeo de qué mensaje es (para minimizarlo y devolverlo al mismo sitio) */
export default function VideoEmbed({ slot, id, href }: { slot: string; id: string; href: string }) {
  const t = useT();
  const linkStart = startSeconds(href);
  const [playing, setPlaying] = useState(false);
  const [start, setStart] = useState(linkStart);
  const [hidden, setHidden] = useState(() => hiddenSlots.has(slot));
  const mini = useMiniSlot() === slot;
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const { time, listen } = useYoutubeTime(frame, playing && !mini, start);

  useEffect(() => {
    const restore = (at: number) => {
      hiddenSlots.delete(slot);
      setHidden(false);
      setStart(at);
      setPlaying(true);
      requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
    };
    restoreHandlers.set(slot, restore);
    if (pendingRestore?.slot === slot) {
      restore(pendingRestore.t);
      pendingRestore = null;
    }
    return () => {
      if (restoreHandlers.get(slot) === restore) restoreHandlers.delete(slot);
    };
  }, [slot]);

  const minimize = () => {
    const at = playing ? Math.floor(time.current) : start;
    void window.arky.videoMinimize({ slot, id, t: at }).then((ok) => {
      if (ok) setPlaying(false);
    });
  };
  const remove = () => {
    if (mini) void window.arky.videoCloseMini();
    hiddenSlots.add(slot);
    setHidden(true);
    setPlaying(false);
    setStart(linkStart);
  };

  if (hidden) {
    return (
      <div className="v-gone" ref={box}>
        <Icon name="pip" />
        <span>{t('video.hidden')}</span>
        <button
          type="button"
          onClick={() => {
            hiddenSlots.delete(slot);
            setHidden(false);
          }}
        >
          {t('video.show')}
        </button>
      </div>
    );
  }

  const thumb = (
    <div className="v-thumb">
      <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" draggable={false} />
      <span className="v-play" aria-hidden>
        <svg viewBox="0 0 24 24">
          <path d="M7 4.5v15l13-7.5Z" />
        </svg>
      </span>
    </div>
  );

  // Sonando en el mini reproductor junto al compañero.
  if (mini) {
    return (
      <div className="video v-minied" ref={box}>
        {thumb}
        <div className="v-meta">
          <span className="v-src on">
            <i aria-hidden /> {t('video.minimized')}
          </span>
          <b>{t('video.title')}</b>
        </div>
        <Rail>
          <RailButton icon="expand" tip={t('video.restore')} onClick={() => void window.arky.videoRestoreMini()} />
          <RailButton icon="x" tip={t('video.close')} danger onClick={remove} />
        </Rail>
      </div>
    );
  }

  if (playing) {
    const params = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', enablejsapi: '1' });
    if (start) params.set('start', String(start));
    // En desarrollo la interfaz tiene origen http y YouTube puede avisar solo a ese origen.
    if (/^https?:/.test(window.location.origin)) params.set('origin', window.location.origin);
    return (
      <div className="v-wrap" ref={box}>
        <div className="video-player">
          <iframe
            ref={frame}
            src={`${YT_ORIGIN}/embed/${id}?${params.toString()}`}
            title={t('video.title')}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            onLoad={listen}
          />
        </div>
        <Rail>
          <RailButton icon="pip" tip={t('video.minimize')} onClick={minimize} />
          <RailButton icon="x" tip={t('video.close')} danger onClick={remove} />
        </Rail>
      </div>
    );
  }

  return (
    <div
      ref={box}
      role="button"
      tabIndex={0}
      className="video"
      onClick={() => setPlaying(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setPlaying(true);
        }
      }}
      data-tip={t('video.play')}
    >
      {thumb}
      <div className="v-meta">
        <span className="v-src">YouTube</span>
        <b>{t('video.title')}</b>
        <a href={href} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} data-tip={t('video.open')}>
          {href.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42)}
          <Icon name="external" />
        </a>
      </div>
      <Rail>
        <RailButton icon="pip" tip={t('video.minimize')} onClick={minimize} />
        <RailButton icon="x" tip={t('video.close')} danger onClick={remove} />
      </Rail>
    </div>
  );
}
