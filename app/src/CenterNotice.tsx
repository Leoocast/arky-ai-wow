import type { ReactNode } from 'react';
import Companion from './Companion';
import { CopyButton } from './WayButton';
import { copyText } from './Welcome';
import { useT } from './i18n';

/**
 * Sin IA, cuando una pestaña no tiene nada que enseñar (sin addon, sin WoW, sin datos del personaje, el Diario
 * vacío…): en el centro del contenido, el compañero, un título, un texto y, si hace falta, el comando para el chat de
 * WoW con su botón de copiar (el mismo bloque de la bienvenida) o un botón. Estilos: .center-notice en noai.css.
 */
export default function CenterNotice({ title, text, cmd, action }: { title: string; text?: string; cmd?: string; action?: ReactNode }) {
  const t = useT();
  return (
    <div className="center-notice" role="status">
      <Companion size={76} className="empty-pal" />
      <h2>{title}</h2>
      {text ? <p>{text}</p> : null}
      {cmd ? (
        <span className="way w-cmd">
          <code>{cmd}</code>
          <CopyButton text={cmd} tip={t('welcome.copyCmd')} onCopy={() => copyText(cmd)} />
        </span>
      ) : null}
      {action}
    </div>
  );
}
