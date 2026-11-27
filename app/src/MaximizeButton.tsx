import { useEffect, useState } from 'react';
import Icon from './Icon';
import { useT } from './i18n';

/**
 * Botón de la barra superior: con la ventana maximizada la hace más pequeña (vuelve al tamaño de antes,
 * como al arrastrarla), y si no, la maximiza. Sigue el estado real aunque cambie arrastrando la barra.
 */
export default function MaximizeButton() {
  const t = useT();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let alive = true;
    void window.arky.isMaximized().then((m) => alive && setMaximized(m));
    const off = window.arky.onMaximized(setMaximized);
    return () => {
      alive = false;
      off();
    };
  }, []);

  const label = t(maximized ? 'titlebar.restore' : 'titlebar.maximize');
  return (
    <button
      type="button"
      className="ib win-btn"
      aria-label={label}
      data-tip={label}
      onClick={async () => setMaximized(await window.arky.toggleMaximize())}
    >
      <Icon name={maximized ? 'restore' : 'maximize'} />
    </button>
  );
}
