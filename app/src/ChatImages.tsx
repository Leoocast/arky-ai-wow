import { createContext, useContext, useEffect, useRef, useState } from 'react';
import ContextMenu from './ContextMenu';
import Icon from './Icon';
import { useT } from './i18n';
import type { Attachment, ImageResult } from './types';
import { httpsUrl, trustedImageUrl } from './web-images';

// Imágenes en el chat: botón ＋ (capturar WoW / subir), miniaturas en los mensajes, imágenes de internet
// en las respuestas y vista ampliada.

/** Abre la vista ampliada (la da App; las respuestas en Markdown no reciben props de App). */
export const OpenLightbox = createContext<((image: Attachment) => void) | null>(null);

/** Lee un File de imagen como data URL. */
export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

interface AddProps {
  disabled: boolean;
  /** Recibe el resultado (o un error) y la etiqueta que llevará el adjunto. */
  onResult(res: ImageResult, label: string): void;
}

/** Botón ＋ del cuadro de texto con sus opciones. */
export function AddImageButton({ disabled, onResult }: AddProps) {
  const t = useT();
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);

  const run = async (fn: () => Promise<ImageResult>, label: string) => {
    setBusy(true);
    try {
      onResult(await fn(), label);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`ib plus ${menu ? 'open' : ''} ${busy ? 'busy' : ''}`}
        disabled={disabled || busy}
        aria-haspopup="menu"
        aria-expanded={Boolean(menu)}
        aria-label={t('images.add')}
        data-tip={busy ? t('images.capturing') : t('images.add')}
        onClick={() => {
          const r = btn.current!.getBoundingClientRect();
          setMenu({ x: r.left, y: r.top - 118 });
        }}
      >
        <Icon name="plus" />
      </button>
      {menu ? (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            {
              label: t('images.captureWow'),
              hint: t('images.captureWowHint'),
              icon: 'camera',
              onSelect: () => run(() => window.arky.captureWow(), t('images.captureLabel')),
            },
            {
              label: t('images.upload'),
              hint: t('images.uploadHint'),
              icon: 'image',
              onSelect: () => run(() => window.arky.pickImage(), t('images.label')),
            },
          ]}
        />
      ) : null}
    </>
  );
}

/** Miniaturas de las imágenes de un mensaje; al pulsar, se amplían. */
export function MessageImages({ attachments, onOpen }: { attachments: Attachment[]; onOpen(a: Attachment): void }) {
  const t = useT();
  const imgs = attachments.filter((a) => a.kind === 'image' && a.thumb);
  if (!imgs.length) return null;
  return (
    <div className="msg-images">
      {imgs.map((a) => (
        <button key={a.key} type="button" className="msg-image" data-tip={t('images.enlarge')} onClick={() => onOpen(a)}>
          <img src={a.thumb} alt={a.label} draggable={false} />
        </button>
      ))}
    </div>
  );
}

/**
 * Imagen de internet en una respuesta (Markdown ![descripción](url)). Las de webs de WoW conocidas se
 * muestran y se amplían al pulsar; las demás, o si no cargan, quedan como enlace (ver web-images.ts).
 */
export function WebImage({ src, alt }: { src?: string; alt?: string }) {
  const t = useT();
  const open = useContext(OpenLightbox);
  const [failed, setFailed] = useState(false);
  const label = alt?.trim() || t('images.webLabel');
  const trusted = trustedImageUrl(src);

  if (trusted && !failed) {
    return (
      <img
        className="web-image"
        src={trusted.href}
        alt={label}
        title={t('images.enlarge')}
        referrerPolicy="no-referrer"
        draggable={false}
        onError={() => setFailed(true)}
        onClick={(e) => {
          // Si la imagen va dentro de un enlace, se amplía en vez de abrir el enlace.
          e.preventDefault();
          e.stopPropagation();
          open?.({ kind: 'image', key: trusted.href, label, thumb: trusted.href, detail: '' });
        }}
      />
    );
  }

  const url = httpsUrl(src);
  if (!url) return null;
  return (
    <a className="web-image-link" href={url.href} target="_blank" rel="noreferrer" title={url.href}>
      <Icon name="image" />
      <span className="wil-text">{label}</span>
      <span className="wil-host">{url.hostname.replace(/^www\./, '')}</span>
      <Icon name="external" />
    </a>
  );
}

/** Vista ampliada de una imagen (carga la imagen completa del disco; mientras, la miniatura). */
export function Lightbox({ image, onClose }: { image: Attachment; onClose(): void }) {
  const t = useT();
  const [src, setSrc] = useState(image.thumb ?? '');

  useEffect(() => {
    let alive = true;
    if (image.imageId) {
      window.arky.getImage(image.imageId).then((full) => {
        if (alive && full) setSrc(full);
      });
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      alive = false;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [image, onClose]);

  return (
    <div className="lightbox" onClick={onClose} role="dialog" aria-label={image.label}>
      <img src={src} alt={image.label} onClick={(e) => e.stopPropagation()} />
      <span className="lightbox-hint">{t('images.lightboxHint')}</span>
    </div>
  );
}
