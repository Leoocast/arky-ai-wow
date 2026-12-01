import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { toast } from './toast';
import type { T } from './i18n';
import type { UpdateState } from './types';

// La versión de Arky y la nueva, si la hay (electron/updates.cjs), en la barra de arriba, a la izquierda de
// «Conectado» (o de «Sin IA»):
// - La versión que se tiene («Beta 13.0») se ve siempre. Al pulsarla, busca una nueva en ese momento (sin esperar a
//   la vuelta de cada 6 horas) y, si no la hay o no se pudo mirar, lo dice.
// - Con una versión nueva, a su izquierda sale el botón para instalarla: la instalada se descarga, se cierra, se
//   instala y vuelve a abrirse; la portable abre la página del release para bajar el zip.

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
  const [current, setCurrent] = useState('');
  const [canCheck, setCanCheck] = useState(false);
  const [checking, setChecking] = useState(false);
  const tRef = useRef(t);
  tRef.current = t;

  useEffect(() => {
    const { getUpdate, onUpdate } = window.arky;
    if (!getUpdate || !onUpdate) return;
    let alive = true;
    void getUpdate().then((r) => {
      if (!alive) return;
      setState(r.state);
      setCurrent(r.current);
      setCanCheck(Boolean(r.canCheck));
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

  if (!current) return null;

  const mine = versionLabel(current);
  const check = async () => {
    if (!canCheck || checking) return;
    setChecking(true);
    try {
      const r = await window.arky.checkUpdate?.();
      // Con una nueva, sale su botón (llega por onUpdate); si no, se dice.
      if (r?.status === 'none') toast(t('update.upToDate', { version: mine }), { ms: 2600 });
      else if (r?.status === 'error') toast(t('update.checkFailed', { error: r.error || '' }), { ok: false, ms: 5000 });
    } finally {
      setChecking(false);
    }
  };
  const versionChip = (
    <button
      type="button"
      className={`version-chip ${canCheck ? 'can-check' : ''} ${checking ? 'checking' : ''}`}
      data-tip={canCheck ? t('update.versionTip', { version: mine }) : t('update.versionTipDev', { version: mine })}
      onClick={check}
      disabled={!canCheck}
      aria-busy={checking}
    >
      {checking ? t('update.checking') : mine}
    </button>
  );

  if (state.status === 'none' || !state.version) return versionChip;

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
    <>
      <button type="button" className={`status update ${state.status}`} data-tip={tip} onClick={install} disabled={!available}>
        <Icon name="download" />
        <span className="status-text">{text}</span>
      </button>
      {versionChip}
    </>
  );
}
