import { useId, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { fechaHoyInstitucional } from '../../domain/horarioProgramacion';
import { usarConfirmacionCierre } from '../../domain/cambiosSinGuardar';
import { confirmarProgramacionesApi, proponerProgramacionesApi } from '../services/programacionesApi';
import { avisarCampoInvalido, DialogoGenares } from './dialogos';
import { ModalFormularioCatalogo } from './ModalFormularioCatalogo';
import { Paginador } from './Paginador';

const DIAS = [
  [1, 'Lunes'], [2, 'Martes'], [3, 'Miércoles'], [4, 'Jueves'],
  [5, 'Viernes'], [6, 'Sábado'], [0, 'Domingo'],
];
const FILAS_POR_PAGINA = 12;

const cambiarSeleccion = (valores, valor, marcado) => marcado ? [...valores, valor] : valores.filter((actual) => actual !== valor);
const minutos = (hora) => {
  const [h, m] = hora.split(':').map(Number);
  return h * 60 + m;
};

export function ModalProgramacionMasiva({ catalogos, periodoId, carreraId, alCerrar, alGuardar }) {
  const idFormulario = useId();
  const idSala = useId();
  const campoSala = useRef(null);
  const [jornadaInicial] = useState(() => ({
    periodoId: catalogos.periodos.some(({ id }) => id === periodoId)
      ? periodoId : catalogos.periodos.find(({ activo }) => activo)?.id ?? '',
    carrerasIds: carreraId ? [carreraId] : [],
    desde: fechaHoyInstitucional(), hasta: '', horaInicio: '08:00', horaFin: '17:00',
    dias: [1, 2, 3, 4, 5], salas: [], duracionEstimadaMinutos: 60,
  }));
  const [jornada, cambiarJornada] = useState(jornadaInicial);
  const [propuesta, cambiarPropuesta] = useState(null);
  const [operacion, cambiarOperacion] = useState('');
  const [pagina, cambiarPagina] = useState(1);
  const [guardadas, cambiarGuardadas] = useState(0);
  const [salaNueva, cambiarSalaNueva] = useState('');
  const asignadas = propuesta?.asignadas ?? [];
  const seleccion = asignadas.filter(({ seleccionada }) => seleccionada);
  const paginas = Math.max(1, Math.ceil(asignadas.length / FILAS_POR_PAGINA));
  const paginaVisible = Math.min(pagina, paginas);
  const filasVisibles = asignadas.slice((paginaVisible - 1) * FILAS_POR_PAGINA, paginaVisible * FILAS_POR_PAGINA);
  const ocupado = Boolean(operacion);
  const cambioJornada = JSON.stringify(jornada) !== JSON.stringify(jornadaInicial) || Boolean(salaNueva);
  const tieneCambios = asignadas.length > 0 || ((!propuesta || !guardadas) && cambioJornada);
  const solicitarCierre = usarConfirmacionCierre(tieneCambios, alCerrar);
  const solicitarCambioJornada = usarConfirmacionCierre(asignadas.length > 0, () => cambiarPropuesta(null));

  function cambiarCampo(campo, valor) {
    cambiarJornada((anterior) => ({ ...anterior, [campo]: valor }));
  }

  async function agregarSala() {
    const sala = salaNueva.trim();
    if (!sala || ocupado) return;
    if (jornada.salas.some((existente) => existente.toLowerCase() === sala.toLowerCase())) {
      await DialogoGenares.fire({ icon: 'info', title: 'La sala ya está en la lista' });
    } else if (jornada.salas.length >= 20) {
      await DialogoGenares.fire({ icon: 'warning', title: 'Máximo de 20 salas por propuesta' });
    } else {
      cambiarCampo('salas', [...jornada.salas, sala]);
      cambiarSalaNueva('');
    }
    campoSala.current?.focus();
  }

  async function generar(evento) {
    evento.preventDefault();
    if (ocupado) return;
    cambiarOperacion('generando');
    try {
      if (salaNueva.trim()) {
        await DialogoGenares.fire({ icon: 'info', title: 'Agregue la sala a la lista', text: 'Pulse + o Enter antes de generar la propuesta.' });
        campoSala.current?.focus();
        return;
      }
      if (!jornada.salas.length || !jornada.dias.length) {
        await DialogoGenares.fire({ icon: 'warning', title: 'Complete la jornada', text: 'Indique al menos una sala y seleccione los días disponibles.' });
        return;
      }
      const resultado = await proponerProgramacionesApi({
        ...jornada, duracionEstimadaMinutos: Number(jornada.duracionEstimadaMinutos),
      });
      cambiarPagina(1);
      cambiarPropuesta({ ...resultado, asignadas: resultado.asignadas.map((fila) => ({ ...fila, seleccionada: true })) });
    } catch (error) {
      await DialogoGenares.fire({ icon: 'error', title: 'No se pudo generar la propuesta', text: error.message });
    } finally {
      cambiarOperacion('');
    }
  }

  function editarFila(idTrabajo, campo, valor) {
    cambiarPropuesta((actual) => ({
      ...actual,
      asignadas: actual.asignadas.map((fila) => fila.idTrabajo === idTrabajo ? { ...fila, [campo]: valor } : fila),
    }));
  }

  async function guardar() {
    if (ocupado || !seleccion.length) return;
    cambiarOperacion('guardando');
    try {
      const fueraDeJornada = seleccion.find((fila) => {
        const dia = new Date(`${fila.fechaProgramada}T00:00:00Z`).getUTCDay();
        return !jornada.dias.includes(dia) || fila.fechaProgramada < jornada.desde || fila.fechaProgramada > jornada.hasta
          || !fila.horaProgramada || minutos(fila.horaProgramada) < minutos(jornada.horaInicio)
          || minutos(fila.horaProgramada) + fila.duracionEstimadaMinutos > minutos(jornada.horaFin);
      });
      if (fueraDeJornada) {
        cambiarPagina(Math.floor(asignadas.indexOf(fueraDeJornada) / FILAS_POR_PAGINA) + 1);
        await DialogoGenares.fire({ icon: 'warning', title: 'Revise la jornada', text: `El horario de «${fueraDeJornada.titulo}» queda fuera de las fechas u horas seleccionadas.` });
        return;
      }
      const confirmacion = await DialogoGenares.fire({
        icon: 'question', title: '¿Guardar las sustentaciones seleccionadas?',
        text: `Se comprobarán nuevamente los cruces de ${seleccion.length} asignaciones antes de guardarlas.`,
        showCancelButton: true, confirmButtonText: 'Guardar', cancelButtonText: 'Cancelar',
      });
      if (!confirmacion.isConfirmed) return;

      const resultados = await confirmarProgramacionesApi(seleccion);
      const idsGuardadas = new Set(resultados.filter(({ id }) => id).map(({ idTrabajo }) => idTrabajo));
      const errores = new Map(resultados.filter(({ error }) => error).map(({ idTrabajo, error }) => [idTrabajo, error]));
      cambiarPropuesta((actual) => ({
        ...actual,
        asignadas: actual.asignadas.filter(({ idTrabajo }) => !idsGuardadas.has(idTrabajo))
          .map((fila) => errores.has(fila.idTrabajo) ? { ...fila, error: errores.get(fila.idTrabajo) } : fila),
      }));
      if (idsGuardadas.size) {
        cambiarGuardadas((actual) => actual + idsGuardadas.size);
      }
      void alGuardar();
      cambiarPagina(1);
      await DialogoGenares.fire({
        icon: errores.size ? 'warning' : 'success',
        title: errores.size ? 'Revise las asignaciones pendientes' : 'Sustentaciones guardadas',
        text: `${idsGuardadas.size} guardadas. ${errores.size} seleccionadas requieren revisión.`,
      });
    } catch (error) {
      void alGuardar();
      await DialogoGenares.fire({ icon: 'error', title: 'No se pudo confirmar el resultado', text: error.message });
    } finally {
      cambiarOperacion('');
    }
  }

  return (
    <ModalFormularioCatalogo abierto titulo="Programación masiva" etiquetaSeccion=""
      descripcion={propuesta ? 'Revise las asignaciones antes de guardarlas.' : 'Elija los trabajos y defina la jornada disponible.'}
      className="cronograma-modal cronograma-masivo" alCerrar={solicitarCierre} guardando={ocupado}
      acciones={<>
        <button className="button button-outline" type="button" onClick={solicitarCierre} disabled={ocupado}>Cerrar</button>
        {propuesta ? <>
          <button className="button button-outline" type="button" onClick={solicitarCambioJornada} disabled={ocupado}>Cambiar jornada</button>
          <button className="button button-primary" type="button" onClick={guardar} disabled={ocupado || !seleccion.length}>
            {ocupado ? 'Guardando…' : `Guardar seleccionadas (${seleccion.length})`}
          </button>
        </> : <button className="button button-primary" type="submit" form={idFormulario} disabled={ocupado}>
          {ocupado ? 'Generando…' : 'Generar propuesta'}
        </button>}
      </>}>
      {!propuesta ? (
        <form id={idFormulario} onSubmit={generar} onInvalid={avisarCampoInvalido} className="cronograma-masivo-jornada">
          <label className="field">Período académico
            <select className="select" required value={jornada.periodoId} onChange={(e) => cambiarCampo('periodoId', e.target.value)}>
              <option value="">Seleccione un período</option>
              {catalogos.periodos.map(({ id, codigo }) => <option key={id} value={id}>{codigo}</option>)}
            </select>
          </label>
          <fieldset className="cronograma-participantes">
            <legend>Carreras</legend>
            <p>Si no selecciona ninguna, se incluyen todas las carreras de su alcance.</p>
            {catalogos.carreras.map(({ id, nombre }) => (
              <label className="cronograma-participante" key={id}>
                <input type="checkbox" checked={jornada.carrerasIds.includes(id)}
                  onChange={(e) => cambiarCampo('carrerasIds', cambiarSeleccion(jornada.carrerasIds, id, e.target.checked))} />
                {nombre}
              </label>
            ))}
          </fieldset>
          <div className="cronograma-form-fields">
            <label className="field">Desde<input className="input" type="date" required value={jornada.desde}
              onChange={(e) => cambiarCampo('desde', e.target.value)} /></label>
            <label className="field">Hasta<input className="input" type="date" required min={jornada.desde} value={jornada.hasta}
              onChange={(e) => cambiarCampo('hasta', e.target.value)} /></label>
            <label className="field">Hora de inicio<input className="input" type="time" required value={jornada.horaInicio}
              onChange={(e) => cambiarCampo('horaInicio', e.target.value)} /></label>
            <label className="field">Hora de fin<input className="input" type="time" required value={jornada.horaFin}
              onChange={(e) => cambiarCampo('horaFin', e.target.value)} /></label>
          </div>
          <fieldset className="cronograma-participantes">
            <legend>Días disponibles</legend>
            <div className="cronograma-masivo-dias">
              {DIAS.map(([dia, nombre]) => (
                <label className="cronograma-participante" key={dia}>
                  <input type="checkbox" checked={jornada.dias.includes(dia)}
                    onChange={(e) => cambiarCampo('dias', cambiarSeleccion(jornada.dias, dia, e.target.checked))} />
                  {nombre}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor={idSala}>Salas disponibles</label>
            <div className="cronograma-sala-entrada">
              <input ref={campoSala} id={idSala} className="input" type="text" placeholder="Nombre de la sala"
                value={salaNueva} maxLength={160} disabled={ocupado} onChange={(e) => cambiarSalaNueva(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
                  e.preventDefault();
                  void agregarSala();
                }} />
              <button className="button button-outline" type="button" disabled={ocupado || !salaNueva.trim()}
                aria-label="Agregar sala" title="Agregar sala" onClick={agregarSala}>
                <Plus size={18} aria-hidden="true" />
              </button>
            </div>
            {jornada.salas.length > 0 && (
              <ul className="cronograma-salas-agregadas" aria-label="Salas agregadas">
                {jornada.salas.map((sala) => (
                  <li key={sala}>
                    <span>{sala}</span>
                    <button className="button button-outline button-sm" type="button" disabled={ocupado}
                      aria-label={`Quitar ${sala}`} title={`Quitar ${sala}`} onClick={() => {
                        cambiarCampo('salas', jornada.salas.filter((existente) => existente !== sala));
                        campoSala.current?.focus();
                      }}>
                      <X size={15} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <label className="field">Duración por sustentación (minutos)
            <input className="input" type="number" min="1" max="240" required value={jornada.duracionEstimadaMinutos}
              onChange={(e) => cambiarCampo('duracionEstimadaMinutos', e.target.value)} />
          </label>
        </form>
      ) : (
        <div className="cronograma-masivo-propuesta">
          <p role="status">{seleccion.length} seleccionadas · {propuesta.pendientes.length} sin asignar · {guardadas} guardadas</p>
          {!asignadas.length && !propuesta.pendientes.length && !guardadas && <p>No hay trabajos disponibles para este período y carreras.</p>}
          {filasVisibles.map((fila) => (
            <article className="cronograma-masivo-fila" key={fila.idTrabajo}>
              <label className="cronograma-participante">
                <input type="checkbox" checked={fila.seleccionada} disabled={ocupado}
                  onChange={(e) => editarFila(fila.idTrabajo, 'seleccionada', e.target.checked)} />
                <strong>{fila.titulo}</strong>
              </label>
              <small>{fila.carrera} · {fila.estudiantes.join(' / ')}</small>
              <div className="cronograma-masivo-horario">
                <label className="field">Fecha<input className="input" type="date" value={fila.fechaProgramada} min={jornada.desde} max={jornada.hasta} disabled={ocupado}
                  onChange={(e) => editarFila(fila.idTrabajo, 'fechaProgramada', e.target.value)} /></label>
                <label className="field">Hora<input className="input" type="time" value={fila.horaProgramada} disabled={ocupado}
                  onChange={(e) => editarFila(fila.idTrabajo, 'horaProgramada', e.target.value)} /></label>
                <label className="field">Sala<select className="select" value={fila.sala} disabled={ocupado} onChange={(e) => editarFila(fila.idTrabajo, 'sala', e.target.value)}>
                  {jornada.salas.map((sala) => <option key={sala}>{sala}</option>)}
                </select></label>
              </div>
              {fila.error && <p className="cronograma-conflict-note" role="alert">{fila.error}</p>}
            </article>
          ))}
          <Paginador paginacion={{ pagina: paginaVisible, paginas, total: asignadas.length, limite: FILAS_POR_PAGINA }}
            alCambiar={cambiarPagina} deshabilitado={ocupado} etiqueta="Páginas de la propuesta" />
          {propuesta.pendientes.length > 0 && (
            <details>
              <summary>Trabajos sin asignar ({propuesta.pendientes.length})</summary>
              <ul>{propuesta.pendientes.map((fila) => <li key={fila.idTrabajo}><strong>{fila.titulo}</strong> · {fila.motivo}</li>)}</ul>
            </details>
          )}
        </div>
      )}
    </ModalFormularioCatalogo>
  );
}
