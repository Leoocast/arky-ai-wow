import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { toast } from './toast';
import type { T } from './i18n';
import type { UpdateState } from './types';

// Versión nueva de Arky (electron/updates.cjs): en la barra de arriba, a la izquierda de «Conectado» (o de «Sin IA»).
// Al pulsarla, la instalada se descarga, se cierra, se instala y vuelve a abrirse; la portable abre la página del
// release para bajar el zip. Sin versión nueva no se ve nada.

/** «1.0.0-beta.13.1» → «Beta 13.1», y las de número entero con .0 («1.0.0-beta.13» → «Beta 13.0»), como los
 *  títulos de los releases; las demás, tal cual. */
export function versionLabel(version: string) {
  const beta = /-beta\.(\d+(?:\.\d+)*)$/.exec(version);
  if (!beta) return version;
  return `Beta ${beta[1].includes('.') ? beta[1] : `${beta[1]}.0`}`;
}

const UPDATED_KEY = 'arky.updatedToast';

export default function UpdateChip({ t }: { t: T }) {
  const [state, setState] = useState<UpdateState>({ status: 'none' });
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    const { getUpdate, onUpdate } = window.arky;
    if (!getUpdate || !onUpdate) return;
    let alive = true;
    void getUpdate().then((r) => {
      if (!alive) return;
      setState(r.state);
      // Recién actualizada (el instalador la abre con --updated): se dice una vez.
      if (r.updated && sessionStorage.getItem(UPDATED_KEY) !== r.current) {
        sessionStorage.setItem(UPDATED_KEY, r.current);
        toast(tRef.current('update.done', { version: versionLabel(r.current) }), { ms: 4000, icon: 'download' });
      }
    });
    const off = onUpdate(setState);
    return () => {
      alive = false;
      off();
    };
  }, []);

  if (state.status === 'none' || !state.version) return null;

  const version = versionLabel(state.version);
  const available = state.status === 'available';
  const text =
    state.status === 'downloading'
      ? t('update.downloading', { n: state.percent ?? 0 })
      : state.status === 'installing'
        ? t('update.installing')
        : t(state.portable ? 'update.download' : 'update.install', { version });
  const tip = available ? t(state.portable ? 'update.tipPortable' : 'update.tip', { version }) : t('update.tipBusy', { version });

  const install = async () => {
    if (!available) return;
    const r = await window.arky.installUpdate?.();
    if (r && !r.ok && r.error) toast(t('update.failed', { error: r.error }), { ok: false, ms: 5000 });
  };

  return (
    <button type="button" className={`status update ${state.status}`} data-tip={tip} onClick={install} disabled={!available}>
      <Icon name="download" />
      <span className="status-text">{text}</span>
    </button>
  );
}
