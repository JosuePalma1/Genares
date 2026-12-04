import { useEffect, useState } from 'react';
import { DialogoGenares } from './dialogos';
import { consultarTextosCalificacion, guardarTextosCalificacion } from '../services/rubricasApi';

const campos = [
  ['encabezado', 'Encabezado institucional', 240],
  ['escrita', 'Título de la evaluación escrita', 220],
  ['oral', 'Título de la evaluación oral', 220],
  ['formatoParte', 'Formato de la etiqueta de parte', 72],
];

export default function TextosCalificacion() {
  const [textos, setTextos] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const controlador = new AbortController();
    consultarTextosCalificacion({ signal: controlador.signal }).then(setTextos).catch((fallo) => {
      if (!controlador.signal.aborted) setError(fallo.message);
    });
    return () => controlador.abort();
  }, []);

  async function guardar(evento) {
    evento.preventDefault();
    setGuardando(true);
    try {
      const { disponible, ...valores } = textos;
      setTextos(await guardarTextosCalificacion(valores));
      await DialogoGenares.fire({ icon: 'success', title: 'Textos guardados' });
    } catch (fallo) {
      await DialogoGenares.fire({ icon: 'error', title: 'No se pudieron guardar los textos', text: fallo.message });
    } finally {
      setGuardando(false);
    }
  }

  return <form className="card config-textos-calificacion" onSubmit={guardar}>
    <h2>Textos de la pantalla de calificación</h2>
    <p>Se aplican a las nuevas versiones de rúbrica. El subtítulo usa el nombre de la modalidad.</p>
    {error && <p role="alert">{error}</p>}
    {textos && <>
      {!textos.disponible && <p role="status">Aplica el SQL de presentación de rúbricas para habilitar el guardado.</p>}
      <fieldset disabled={guardando || !textos.disponible}>
        <div className="field">
          <label htmlFor="escala-final-predeterminada">Escala predeterminada de la nota final</label>
          <input id="escala-final-predeterminada" className="input" type="number" min={1} max={999} step={1}
            value={textos.escalaPredeterminada} required
            onChange={(e) => setTextos({ ...textos, escalaPredeterminada: e.target.value === '' ? '' : Number(e.target.value) })} />
          <small>{textos.escalaPredeterminada ? `${textos.escalaPredeterminada} puntos = ${textos.escalaPredeterminada}/${textos.escalaPredeterminada}` : 'Ingresa un entero entre 1 y 999.'}</small>
        </div>
        {campos.map(([campo, etiqueta, maxLength]) => <div className="field" key={campo}>
          <label htmlFor={`textos-calificacion-${campo}`}>{etiqueta}</label>
          <input id={`textos-calificacion-${campo}`} className="input" value={textos[campo]} maxLength={maxLength}
            required={campo !== 'formatoParte'} onChange={(e) => setTextos({ ...textos, [campo]: e.target.value })} />
          {campo === 'formatoParte' && <small>Usa {'{parte}'} para el número de la etapa. Ejemplo: Parte {'{parte}'} muestra Parte I. Vacío oculta la etiqueta.</small>}
        </div>)}
        <div className="config-textos-vistas" aria-label="Vista previa de los encabezados">
          {[['escrita', 'I'], ['oral', 'II']].map(([campo, parte]) => (
            <div className="config-textos-vista" key={campo}>
              <strong>{textos[campo]}</strong>
              <span>{textos.encabezado}</span>
              {textos.formatoParte && <span>{textos.formatoParte.replaceAll('{parte}', parte)}</span>}
            </div>
          ))}
        </div>
        <button type="submit" className="button button-primary">{guardando ? 'Guardando…' : 'Guardar textos'}</button>
      </fieldset>
    </>}
  </form>;
}
