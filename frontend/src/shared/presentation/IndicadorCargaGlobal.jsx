import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import './styles/cargaGlobal.css';

export function IndicadorCargaGlobal({ pendiente }) {
  const [visible, establecerVisible] = useState(false);

  useEffect(() => {
    const temporizador = window.setTimeout(() => establecerVisible(pendiente), pendiente ? 180 : 120);
    return () => window.clearTimeout(temporizador);
  }, [pendiente]);

  useEffect(() => {
    if (!visible) return undefined;
    const bloquearTecla = (evento) => {
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      evento.preventDefault();
      evento.stopImmediatePropagation();
    };
    window.addEventListener('keydown', bloquearTecla, true);
    return () => window.removeEventListener('keydown', bloquearTecla, true);
  }, [visible]);

  if (!visible) return null;
  return createPortal(
    <div className="carga-global">
      <div className="carga-global-indicador" role="status">
        <span className="carga-global-giro" aria-hidden="true" />
        Cargando…
      </div>
    </div>,
    document.body,
  );
}
