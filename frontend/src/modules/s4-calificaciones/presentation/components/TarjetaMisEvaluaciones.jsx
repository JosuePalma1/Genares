import { Link } from 'react-router-dom';
import { formatearFecha } from '../../domain/flujoTrabajo';
import { EnlaceConsulta, InsigniaEstado } from './interfaz';

const ESTADOS = {
  PENDIENTE: ['Pendiente', 'info'],
  BORRADOR: ['Borrador', 'progress'],
  CERRADA: ['Cerrada', 'success'],
  NO_ASIGNADA: ['Sin asignación', 'info'],
};
const nombre = (persona) => [persona.nombres, persona.apellidos].filter(Boolean).join(' ');
const SIN_PROGRAMACION = 'Falta programar la sustentación.';

function bloqueoEvaluacion(etapa, { puedeCalificar, finalizado, oralSinSesion }, cantidadSesiones = 0) {
  const requiereSesion = etapa.requiereSesion ?? etapa.tipo === 'ORAL';
  if (etapa.estado === 'NO_ASIGNADA') return 'Tu perfil no tiene un puesto del tribunal para esta etapa.';
  if (etapa.estado === 'CERRADA') return null;
  if (finalizado) return 'El trabajo está finalizado.';
  if (!puedeCalificar) return 'Tu perfil tiene acceso de consulta.';
  if (requiereSesion && cantidadSesiones > 1) return 'Hay más de una sustentación vigente para este estudiante.';
  if (requiereSesion && cantidadSesiones === 0 && !oralSinSesion) return SIN_PROGRAMACION;
  return null;
}

function FilaEvaluacion({ etapa, trabajoId, bloqueo, estudiante, mostrarEstudiante, sesion, prioritaria = true }) {
  const cerrada = etapa.estado === 'CERRADA';
  const borrador = etapa.estado === 'BORRADOR';
  const [estado, tono] = bloqueo === SIN_PROGRAMACION && !borrador
    ? ['Por programar', 'pending'] : ESTADOS[etapa.estado];
  const consulta = cerrada || (borrador && Boolean(bloqueo));
  const tipo = etapa.tipo === 'ESCRITA' ? 'escrita' : 'oral';
  const nombreAccion = etapa.personalizada ? etapa.nombre : tipo;
  const nota = cerrada && etapa.calificacion != null
    ? [etapa.calificacion, etapa.calificacionMaxima].filter(valor => valor != null)
      .map(valor => valor.replace('.', ',')).join(' / ')
    : '';
  const accion = cerrada ? `${etapa.personalizada ? 'Ver' : 'Ver evaluación'} ${nombreAccion}${nota ? ` [${nota}]` : ''}`
    : etapa.personalizada
      ? `${consulta ? 'Ver borrador' : borrador ? 'Continuar borrador' : 'Calificar'} · ${nombreAccion}`
      : consulta ? 'Ver evaluación' : borrador ? 'Continuar borrador' : `Calificar ${tipo}`;
  const ruta = etapa.tipo === 'ESCRITA' ? 'escrita' : `oral/${etapa.idEstudiante}`;
  const parametros = new URLSearchParams({ etapa: etapa.idEtapa });
  if (etapa.idEvaluador) parametros.set('evaluador', etapa.idEvaluador);
  if (!consulta) {
    parametros.set('vista', 'independiente');
    parametros.set('volver', '/mis-evaluaciones');
  }
  return (
    <div className="mis-evaluaciones-fila">
      <div className="mis-evaluaciones-etapa">
        <strong>{etapa.nombre}</strong>
        <InsigniaEstado estado={estado} tono={tono} />
        {mostrarEstudiante && <span className="mis-evaluaciones-sesion">{estudiante}</span>}
        {sesion && <small>Sustentación · {formatearFecha(sesion.fecha)} · {sesion.inicio}</small>}
        {bloqueo && (bloqueo !== SIN_PROGRAMACION || borrador) && <small>{bloqueo}</small>}
      </div>
      {(!bloqueo || consulta) && <Link className={`button button-${!consulta && prioritaria ? 'primary' : 'outline'}`}
        to={`/evaluaciones/${trabajoId}/${ruta}?${parametros}`}
        target={consulta ? undefined : '_blank'} rel={consulta ? undefined : 'noopener'}
        aria-label={estudiante ? `${accion} de ${estudiante}` : undefined}>{accion}</Link>}
    </div>
  );
}

export function TarjetaMisEvaluaciones({ trabajo, etapaEvaluacion, estadoEvaluacion }) {
  const resumen = trabajo.resumenEvaluaciones;
  const conFiltro = Boolean(etapaEvaluacion || estadoEvaluacion);
  const etapas = (resumen?.etapas ?? []).filter(({ tipo, estado }) =>
    (!etapaEvaluacion || tipo === etapaEvaluacion) && (!estadoEvaluacion || estado === estadoEvaluacion));
  const escritas = etapas.filter((etapa) => etapa.tipo === 'ESCRITA');
  const finalizado = trabajo.estadoProceso === 'FINALIZADO';
  const contexto = { trabajoId: trabajo.id, puedeCalificar: resumen?.puedeCalificar, finalizado, oralSinSesion: trabajo.oralSinSesion };
  const filasEscritas = escritas.map((etapa) => ({ etapa, bloqueo: bloqueoEvaluacion(etapa, contexto) }));
  const escritaDisponible = filasEscritas.some(({ etapa, bloqueo }) => !bloqueo && etapa.estado !== 'CERRADA');
  const estudiantes = trabajo.estudiantes.map((estudiante) => {
    const sesiones = (trabajo.sesiones ?? []).filter((sesion) =>
      sesion.estado !== 'CANCELADA' && Number(sesion.estadoRegistro ?? 1) === 1
      && sesion.participantes.includes(estudiante.id));
    const sesion = sesiones.length === 1 ? sesiones[0] : null;
    const orales = etapas.filter((etapa) => etapa.idEstudiante === estudiante.id).map((etapa) => ({
      etapa, estudiante, sesion, bloqueo: bloqueoEvaluacion(etapa, contexto, sesiones.length),
    }));
    return { estudiante, sesion, orales };
  });
  const filasOrales = estudiantes.flatMap(({ orales }) => orales);
  const oralPorProgramar = filasOrales.length > 1
    && estudiantes.every(({ orales }) => orales.length === 1)
    && filasOrales.every(({ etapa, bloqueo }) => etapa.idEtapa === filasOrales[0].etapa.idEtapa
      && etapa.estado === 'PENDIENTE' && bloqueo === SIN_PROGRAMACION);
  const detalleEstudiantes = estudiantes
    .filter(({ orales }) => !conFiltro || filasEscritas.length > 0 || orales.length > 0)
    .map(({ estudiante, sesion, orales }) => ({
      estudiante,
      conResultado: resumen?.conResultado.includes(estudiante.id),
      sesion: orales.length === 0 ? sesion : null,
    }))
    .filter(({ conResultado, sesion }) => conResultado || sesion);

  return (
    <article className="evaluaciones-api-card mis-evaluaciones-tarjeta">
      <header>
        <h2>{trabajo.titulo}</h2>
        {trabajo.estudiantes.length > 0 && <p className="mis-evaluaciones-estudiantes">
          {trabajo.estudiantes.map(nombre).join(' / ')}
        </p>}
        <p className="mis-evaluaciones-meta">{[trabajo.carrera, trabajo.periodo].filter(Boolean).join(' · ')}</p>
      </header>
      {!trabajo.miembrosTribunal.length ? <p>Falta asignar el tribunal.</p> : resumen?.etapas.length === 0 && (
        <div className="mis-evaluaciones-fila">
          <p>{trabajo.rubrica ? 'La rúbrica asignada no tiene etapas de calificación disponibles.' : 'Falta asignar una rúbrica.'}</p>
          {!trabajo.rubrica && resumen.puedeCalificar && !finalizado && <Link className="button button-outline"
            to={`/evaluaciones/${trabajo.id}/escrita?vista=independiente&volver=%2Fmis-evaluaciones`}
            target="_blank" rel="noopener">Abrir evaluación</Link>}
        </div>
      )}
      {(filasEscritas.length > 0 || filasOrales.length > 0) && (
        <section className="mis-evaluaciones-etapas" aria-label="Etapas de evaluación">
          {filasEscritas.map(({ etapa, bloqueo }) => <FilaEvaluacion key={etapa.idEtapa}
            trabajoId={trabajo.id} etapa={etapa} bloqueo={bloqueo} />)}
          {oralPorProgramar ? <div className="mis-evaluaciones-fila">
            <div className="mis-evaluaciones-etapa">
              <strong>{filasOrales[0].etapa.nombre}</strong>
              <InsigniaEstado estado="Por programar" tono="pending" />
            </div>
          </div> : filasOrales.map(({ etapa, estudiante, bloqueo, sesion }) => <FilaEvaluacion
            key={`${estudiante.id}-${etapa.idEtapa}`} trabajoId={trabajo.id}
            etapa={etapa} estudiante={nombre(estudiante)} mostrarEstudiante={estudiantes.length > 1} bloqueo={bloqueo}
            sesion={sesion} prioritaria={!escritaDisponible} />)}
        </section>
      )}
      <footer className="mis-evaluaciones-datos">
        <dl>
          <div><dt>Tribunal</dt><dd>{trabajo.miembrosTribunal.map(nombre).join(' / ') || 'Pendiente de asignación'}</dd></div>
          <div><dt>Modalidad</dt><dd>{trabajo.modalidad}</dd></div>
          <div><dt>Rúbrica</dt><dd>{trabajo.rubrica ? [trabajo.rubrica, trabajo.versionRubrica].filter(Boolean).join(' · ') : 'Sin rúbrica asignada'}</dd></div>
        </dl>
        {detalleEstudiantes.length > 0 && <details className="mis-evaluaciones-detalles">
          <summary>Ver detalle</summary>
          {detalleEstudiantes.map(({ estudiante, sesion, conResultado }) => (
            <section className="mis-evaluaciones-grupo" key={estudiante.id} aria-label={nombre(estudiante)}>
              <header className="mis-evaluaciones-fila">
                <h3>{nombre(estudiante)}</h3>
                {conResultado && (
                  <EnlaceConsulta to={`/resultados/${trabajo.id}/${estudiante.id}`}>Ver resultado</EnlaceConsulta>
                )}
              </header>
              {sesion && <small className="mis-evaluaciones-sesion">
                Sustentación · {formatearFecha(sesion.fecha)} · {sesion.inicio}
              </small>}
            </section>
          ))}
        </details>}
      </footer>
    </article>
  );
}
