import { useEffect, useRef, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import './desplazamientoPagina.css';

export function usarDesplazamientoPagina() {
  const [mostrarSubir, establecerMostrarSubir] = useState(false);
  const cuadroDesplazamiento = useRef(null);


  useEffect(() => {
    const alDesplazar = () => establecerMostrarSubir(window.scrollY > 500);
    const cancelarDesplazamiento = () => window.cancelAnimationFrame(cuadroDesplazamiento.current);
    alDesplazar();
    window.addEventListener('scroll', alDesplazar, { passive: true });
    window.addEventListener('wheel', cancelarDesplazamiento, { passive: true });
    window.addEventListener('touchstart', cancelarDesplazamiento, { passive: true });
    return () => {
      cancelarDesplazamiento();
      window.removeEventListener('scroll', alDesplazar);
      window.removeEventListener('wheel', cancelarDesplazamiento);
      window.removeEventListener('touchstart', cancelarDesplazamiento);
    };
  }, []);

  function desplazarHasta(top, enfocar) {
    window.cancelAnimationFrame(cuadroDesplazamiento.current);
    const inicio = window.scrollY;
    const maximo = document.documentElement.scrollHeight - window.innerHeight;
    const destino = Math.max(0, Math.min(top, maximo));
    const distancia = destino - inicio;
    if (Math.abs(distancia) < 1) {
      window.scrollTo({ top: destino, behavior: 'instant' });
      enfocar?.();
      return;
    }
    const duracion = Math.min(650, Math.max(420, Math.abs(distancia) * 0.5));
    const comienzo = performance.now();
    function animar(momento) {
      const avance = Math.min(1, Math.max(0, (momento - comienzo) / duracion));
      const suavizado = avance * avance * (3 - 2 * avance);
      window.scrollTo({ top: inicio + distancia * suavizado, behavior: 'instant' });
      if (avance < 1) cuadroDesplazamiento.current = window.requestAnimationFrame(animar);
      else enfocar?.();
    }
    cuadroDesplazamiento.current = window.requestAnimationFrame(animar);
  }

  return { mostrarSubir, desplazarHasta };
}

export function BotonSubirPagina({ visible, desplazarHasta, idInicio, etiqueta }) {
  if (!visible) return null;
  return (
    <button type="button" className="button button-primary boton-subir-inicio" aria-label={etiqueta}
      onClick={() => desplazarHasta(0, () => document.getElementById(idInicio)?.focus({ preventScroll: true }))}>
      <ArrowUp size={18} aria-hidden="true" /> Subir
    </button>
  );
}
