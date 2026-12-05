import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, ArrowUpRight, BookOpenCheck, CalendarClock, Check, CheckCircle2, ChevronDown, FileClock, FileSearch, GraduationCap,
  RefreshCw, UserRound, UsersRound,
} from 'lucide-react';
import { AlertaInstitucional, BotonVolver, EncabezadoPagina, EnlaceConsulta, EstadoVacio, InsigniaEstado } from '../components/interfaz';
import { codigoVisibleTrabajo, estadoAcademicoLegible, referenciaTrabajo } from '../../domain/etiquetasAcademicas';
import { etiquetaEstadoResultado } from '../../domain/seguimientoAcademico';
import { origenConsultaValido } from '../../domain/navegacionRetorno';
import { usarPaginaTrabajosApi, usarTrabajoApi } from '../hooks/usarTrabajosApi';
import { usarEvaluacionesTrabajoApi } from '../hooks/usarEvaluacionesApi';
import { getJsonApi, postJsonApi, ErrorConexionApi, ErrorRespuestaApi } from '../services/clienteHttp';
import { consultarDocumentos, obtenerPdfVersionRubrica } from '../services/documentosApi';
import { usarTrazabilidadTrabajoApi } from '../hooks/usarTrazabilidadTrabajoApi';
import { usarValorDiferido } from '../hooks/usarValorDiferido';
import { Paginador } from '../components/Paginador';
import { ModalFormularioCatalogo } from '../components/ModalFormularioCatalogo';
import { SelectorPeriodo } from '../components/SelectorPeriodo';
import { RubricasPdfEstudiante } from '../components/RubricasPdfEstudiante';
import { BotonDocumentoPdf, BotonPdf } from '../components/BotonPdf';
import { BotonSubirPagina, usarDesplazamientoPagina } from '../components/DesplazamientoPagina';
import './trabajosApi.css';

export const TRABAJOS_POR_PAGINA = 25;

const ETIQUETAS_ESTADO = Object.freeze({
  REGISTRADO: 'Registrado',
  TRIBUNAL_ASIGNADO: 'Tribunal asignado',
  REVISION_ESCRITA_PENDIENTE: 'Revisión escrita pendiente',
  REVISION_ESCRITA_COMPLETADA: 'Revisión escrita completada',
  SUSTENTACION_PROGRAMADA: 'Sustentación programada',
  SUSTENTACION_PENDIENTE: 'Sustentación pendiente',
  EVALUACION_COMPLETADA: 'Evaluación completada',
  FINALIZADO: 'Finalizado',
});

function estadoLegible(estado) {
  return ETIQUETAS_ESTADO[estado] ?? estadoAcademicoLegible(estado);
}

function nombre(persona) {
  return [persona?.nombres, persona?.apellidos].filter(Boolean).join(' ') || 'Sin relación registrada';
}

function textoError(error) {
  if (error?.status === 404) return 'No existe un trabajo con ese identificador.';
  if (error?.status === 401 || error?.status === 403) return 'Su perfil no tiene permiso para consultar este trabajo.';
  if (error?.message?.includes('UUID')) return 'El enlace no identifica un trabajo válido.';
  if (error instanceof ErrorConexionApi || error instanceof ErrorRespuestaApi || error?.status >= 500) return error.message;
  return 'No fue posible consultar los trabajos. Intente de nuevo.';
}

function EstadoCarga({ estado, error, reintentar }) {
  if (estado === 'cargando') return <div className="card" role="status">Cargando expedientes…</div>;
  if (estado === 'error') return (
    <AlertaInstitucional className="trabajos-api-error" tono="danger" role="alert" titulo="No se pudieron consultar los trabajos">
      <p>{textoError(error)}</p>
      <button className="button button-outline" type="button" onClick={reintentar}>Reintentar</button>
    </AlertaInstitucional>
  );
  return null;
}

function datosTribunal(trabajo) {
  if (trabajo.estadoTribunal === 'CONFIRMADO' && trabajo.miembrosTribunal.length) {
    return trabajo.miembrosTribunal.map(nombre).join(' / ');
  }
  if (trabajo.estadoTribunal === 'BORRADOR') return 'Propuesta registrada, pendiente de confirmación';
  return 'No hay tribunal confirmado';
}

const ETIQUETAS_EVENTO = Object.freeze({
  TRABAJO_REGISTRADO: 'Trabajo registrado',
  TRABAJO_ESTADO_CAMBIADO: 'Estado del trabajo actualizado',
  TRIBUNAL_ASIGNADO: 'Tribunal asignado',
  TRIBUNAL_CONFIRMADO: 'Tribunal confirmado',
  TRIBUNAL_ESTADO_CAMBIADO: 'Estado del tribunal actualizado',
  TRIBUNAL_MIEMBRO_AGREGADO: 'Miembro del tribunal agregado',
  TRIBUNAL_MIEMBRO_RETIRADO: 'Miembro del tribunal retirado',
  TRIBUNAL_MIEMBRO_ACTUALIZADO: 'Miembro del tribunal actualizado',
  TUTOR_ASIGNADO: 'Tutor asignado',
  TUTORIA_FINALIZADA: 'Tutoría finalizada',
  ESTUDIANTE_AGREGADO: 'Estudiante agregado',
  ESTUDIANTE_RETIRADO: 'Estudiante retirado',
  ORDEN_AUTORIA_CAMBIADO: 'Orden de autoría actualizado',
  EVALUACION_CREADA: 'Evaluación creada',
  PUNTAJES_EVALUACION_REGISTRADOS: 'Puntajes registrados',
  EVALUACION_CERRADA: 'Evaluación cerrada',
  EVALUACION_TRASPASADA: 'Evaluación traspasada a estudiante',
  SUSTENTACION_PROGRAMADA: 'Sustentación programada',
  SUSTENTACION_REPROGRAMADA: 'Sustentación reprogramada',
  SUSTENTACION_INICIADA: 'Sustentación iniciada',
  SUSTENTACION_FINALIZADA: 'Sustentación finalizada',
  SUSTENTACION_ESTADO_CAMBIADO: 'Estado de sustentación actualizado',
  ACTA_ARCHIVADA: 'Acta archivada',
  TRABAJO_FINALIZADO: 'Trabajo finalizado',
  CORRECCION_EVALUACION_APLICADA: 'Corrección extraordinaria aplicada',
  RUBRICA_AUDITADA: 'Auditoría de rúbrica relacionada',
});

const ETIQUETAS_ORIGEN = Object.freeze({
  TRABAJO: 'Trabajo', TRIBUNAL: 'Tribunal', TUTORIA: 'Tutoría', EVALUACION: 'Evaluación',
  TRASPASO: 'Traspaso', PROGRAMACION: 'Programación', DOCUMENTO: 'Documento', RUBRICA: 'Rúbrica',
});

function fechaTrazabilidad(valor) {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? 'Fecha no disponible' : fecha.toLocaleString('es-CO');
}

const PASOS_PROCESO = Object.freeze([
  { id: 'registrado', etiqueta: 'Registrado' },
  { id: 'tribunal', etiqueta: 'Tribunal asignado' },
  { id: 'revision-pendiente', etiqueta: 'Revisión escrita pendiente' },
  { id: 'revision-completada', etiqueta: 'Revisión escrita completada' },
  { id: 'sustentacion-programada', etiqueta: 'Sustentación programada' },
  { id: 'sustentacion-pendiente', etiqueta: 'Sustentación pendiente' },
  { id: 'evaluacion-completada', etiqueta: 'Evaluación completada' },
  { id: 'finalizado', etiqueta: 'Finalizado' },
]);

function progresoVerificadoTrabajo(trabajo) {
  const hitosConfirmados = new Set(['registrado']);
  const programacionActiva = trabajo.programacion
    && ['PROGRAMADA', 'EN_SUSTENTACION', 'FINALIZADA'].includes(trabajo.programacion.estado);

  if (trabajo.estadoTribunal === 'CONFIRMADO' && trabajo.miembrosTribunal.length > 0) hitosConfirmados.add('tribunal');
  if (trabajo.estado === 'REVISION_ESCRITA_COMPLETADA') hitosConfirmados.add('revision-completada');
  if (programacionActiva || trabajo.estado === 'SUSTENTACION_PROGRAMADA') hitosConfirmados.add('sustentacion-programada');
  if (trabajo.estado === 'EVALUACION_COMPLETADA') hitosConfirmados.add('evaluacion-completada');
  if (trabajo.estado === 'FINALIZADO') hitosConfirmados.add('finalizado');

  const confirmados = hitosConfirmados.size;
  return {
    confirmados,
    total: PASOS_PROCESO.length,
    porcentaje: Math.round((confirmados / PASOS_PROCESO.length) * 100),
  };
}

function etapasConsolidacion(consolidacion) {
  return (consolidacion?.estudiantes ?? []).flatMap(({ estudiante, etapas }) => (
    etapas.map((etapa) => ({ ...etapa, estudiante }))
  ));
}

function datosProgreso(trabajo, consultaEvaluaciones) {
  const consolidacion = consultaEvaluaciones.estado === 'listo' ? consultaEvaluaciones.consolidacion : null;
  const etapas = etapasConsolidacion(consolidacion);
  const todasLasEtapasCompletas = Boolean(consolidacion?.estudiantes.length)
    && consolidacion.estudiantes.every(({ etapas: etapasEstudiante }) => (
      etapasEstudiante.length > 0 && etapasEstudiante.every(({ estado }) => estado === 'COMPLETA')
    ));
  const estadoActual = trabajo.estado;
  const programacion = trabajo.programacion;
  const estadoEtapas = (id) => {
    switch (id) {
      case 'registrado':
        return { detalle: 'Trabajo registrado', completado: true };
      case 'tribunal':
        if (trabajo.estadoTribunal === 'CONFIRMADO') return { detalle: 'Tribunal confirmado', completado: true };
        if (trabajo.estadoTribunal === 'BORRADOR' || estadoActual === 'TRIBUNAL_ASIGNADO') {
          return { detalle: trabajo.estadoTribunal === 'BORRADOR' ? 'Pendiente de confirmación' : 'Estado actual del trabajo', actual: true };
        }
        return { detalle: estadoAcademicoLegible(trabajo.estadoTribunal, 'Sin estado de tribunal registrado') };
      case 'revision-pendiente':
        return estadoActual === 'REVISION_ESCRITA_PENDIENTE'
          ? { detalle: `Estado actual: ${estadoLegible(estadoActual)}`, actual: true }
          : { detalle: 'No confirmado por el estado actual del trabajo' };
      case 'revision-completada':
        return estadoActual === 'REVISION_ESCRITA_COMPLETADA'
          ? { detalle: `Estado registrado: ${estadoLegible(estadoActual)}`, completado: true }
          : { detalle: 'No confirmado por el estado actual del trabajo' };
      case 'sustentacion-programada':
        if (programacion && ['PROGRAMADA', 'EN_SUSTENTACION', 'FINALIZADA'].includes(programacion.estado)) {
          return { detalle: `Programación: ${programacion.estado}`, completado: true };
        }
        if (estadoActual === 'SUSTENTACION_PROGRAMADA') return { detalle: `Estado actual: ${estadoLegible(estadoActual)}`, actual: true };
        return { detalle: programacion?.estado ?? 'Sin programación registrada' };
      case 'sustentacion-pendiente':
        return estadoActual === 'SUSTENTACION_PENDIENTE'
          ? { detalle: `Estado actual: ${estadoLegible(estadoActual)}`, actual: true }
          : { detalle: 'No confirmado por el estado actual del trabajo' };
      case 'evaluacion-completada':
        if (estadoActual === 'EVALUACION_COMPLETADA' || todasLasEtapasCompletas) {
          return { detalle: 'Completada según los estados de evaluación', completado: true };
        }
        if (etapas.length) {
          const completas = etapas.filter(({ estado }) => estado === 'COMPLETA').length;
          return { detalle: `${completas} de ${etapas.length} estados de etapa completos` };
        }
        return { detalle: 'Sin estado de evaluación disponible' };
      case 'finalizado':
        return estadoActual === 'FINALIZADO'
          ? { detalle: 'Trabajo finalizado', completado: true }
          : { detalle: 'No confirmado por el estado actual del trabajo' };
      default:
        return { detalle: 'Sin estado disponible' };
    }
  };

  return { estadoEtapas };
}

function AvanceTrabajoApi({ trabajo, consultaEvaluaciones }) {
  const [flujo,setFlujo] = useState(null);
  const [errorFlujo,setErrorFlujo] = useState('');
  const [ocupado,setOcupado] = useState(false);
  const ruta = '/configuracion-general/trabajos/'+trabajo.id;
  useEffect(()=>{
    const abort=new AbortController();
    setFlujo(null); setErrorFlujo('');
    if (trabajo.versionFlujo > 1) getJsonApi(ruta,{signal:abort.signal}).then(setFlujo).catch(e=>{if(!abort.signal.aborted)setErrorFlujo(e.message);});
    return ()=>abort.abort();
  },[ruta,trabajo.versionFlujo]);
  async function cambiar(paso,accion) {
    setOcupado(true); setErrorFlujo('');
    try {await postJsonApi(ruta+'/pasos/'+paso,{accion});setFlujo(await getJsonApi(ruta));}
    catch(e){setErrorFlujo(e.message);} finally{setOcupado(false);}
  }
  const { estadoEtapas } = datosProgreso(trabajo, consultaEvaluaciones);

  return (
    <section className="card trabajo-progress trabajo-progress-api" aria-labelledby={`trabajo-progress-${trabajo.id}`}>
      <div className="card-header trabajo-progress-header">
        <div>
          <h2 id={`trabajo-progress-${trabajo.id}`}>Avance del proceso</h2>
          <p className="text-muted mb-0">Avance del trabajo según sus estados y evaluaciones</p>
        </div>
        <InsigniaEstado tono={trabajo.estado === 'FINALIZADO' ? 'success' : 'info'}>{estadoLegible(trabajo.estado)}</InsigniaEstado>
      </div>

      {/* Se desplaza en horizontal en pantallas medianas: debe poder alcanzarse con el teclado (WCAG 2.1.1). */}
      <div className="card-body trabajo-progress-timeline" tabIndex={0} role="region" aria-label="Avance del proceso; desplazamiento horizontal disponible">
        <ol className="process-steps" aria-label="Etapas del trabajo">
          {(flujo?.version > 1 ? flujo.pasos : PASOS_PROCESO).map((paso, indice) => {
            const progreso = paso.tipo ? {completado:paso.cumplido, detalle:paso.estado === 'SOLICITADO' ? 'Esperando aprobación' : paso.estado.toLowerCase()} : estadoEtapas(paso.id);
            return (
              <li
                className={`process-step ${progreso.completado ? 'is-done' : ''} ${progreso.actual ? 'is-current' : ''}`.trim()}
                key={paso.id}
                aria-current={progreso.actual ? 'step' : undefined}
              >
                <span className="process-step-marker" aria-hidden="true">
                  {progreso.completado ? <Check /> : indice + 1}
                </span>
                <span>{paso.nombre ?? paso.etiqueta}</span>
                <small className="trabajo-progress-step-detail">{progreso.detalle}</small>
                {paso.acciones?.map(accion=><button type="button" key={accion} disabled={ocupado} onClick={()=>cambiar(paso.id,accion)}>
                  {accion==='SOLICITAR'?(paso.aprobadores.length?'Solicitar aprobación':'Marcar cumplido'):accion==='APROBAR'?'Aprobar':'Rechazar'}</button>)}
              </li>
            );
          })}
        </ol>
      </div>

      {flujo?.historial?.length>0 && <details><summary>Historial de pasos</summary><ol>{flujo.historial.map((h,i)=>
        <li key={i}>{flujo.pasos.find(p=>p.id===h.paso)?.nombre} · {h.accion} · {h.actor} · {new Date(h.fecha).toLocaleString()}</li>)}</ol></details>}
      {errorFlujo && <p role="alert">{errorFlujo}</p>}
      <p className="trabajo-source-note">Las etapas sin evidencia de estado se mantienen sin marcar. Este resumen no reconstruye transiciones históricas.</p>
    </section>
  );
}

export function TrazabilidadTrabajoApi({ trabajoId }) {
  const consulta = usarTrazabilidadTrabajoApi(trabajoId);
  const eventos = [...consulta.elementos].sort((izquierdo, derecho) => (
    new Date(izquierdo.ocurridoEn).getTime() - new Date(derecho.ocurridoEn).getTime()
    || izquierdo.id.localeCompare(derecho.id)
  ));

  return (
    <section className="trabajo-history-panel" aria-labelledby="trabajo-history-title">
      <header>
        <div>
          <span className="section-kicker">Trazabilidad disponible</span>
          <h2 id="trabajo-history-title">Historial registrado</h2>
          {consulta.estado === 'listo' && <InsigniaEstado tono={consulta.metadatos?.completa ? 'success' : 'warning'}>
            {consulta.metadatos?.completa ? 'Historial completo' : 'Historial parcial'}
          </InsigniaEstado>}
        </div>
        <FileClock size={22} aria-hidden="true" />
      </header>
      {consulta.estado === 'cargando' && <p className="trabajo-history-empty" role="status">Cargando historial…</p>}
      {consulta.estado === 'error' && <AlertaInstitucional className="trabajo-history-api-alert" tono="danger" titulo="No se pudo consultar la trazabilidad">
        <p>{consulta.error?.message ?? 'No se recibió el historial disponible.'}</p>
        <button className="button button-outline" type="button" onClick={consulta.recargar}>Reintentar</button>
      </AlertaInstitucional>}
      {consulta.estado === 'listo' && eventos.length === 0 && (
        <p className="trabajo-history-empty">No hay acontecimientos históricos registrados para este expediente.</p>
      )}
      {consulta.estado === 'listo' && eventos.length > 0 && <ol>
        {eventos.map((evento) => (
          <li key={evento.id}>
            <span aria-hidden="true"><CheckCircle2 size={17} /></span>
            <div>
              <strong>{ETIQUETAS_EVENTO[evento.tipo] ?? evento.tipo.replaceAll('_', ' ').toLocaleLowerCase('es-CO')}</strong>
              <p>{evento.actor?.disponible ? 'Responsable registrado' : 'Responsable no disponible'} · {ETIQUETAS_ORIGEN[evento.origen] ?? evento.origen} · evidencia {evento.evidencia.toLocaleLowerCase('es-CO')}</p>
            </div>
            <time dateTime={evento.ocurridoEn}>{fechaTrazabilidad(evento.ocurridoEn)}</time>
          </li>
        ))}
      </ol>}
      {consulta.error && consulta.estado === 'listo' && <AlertaInstitucional tono="warning" titulo="No se cargó la siguiente página">
        <p>{consulta.error.message}</p>
      </AlertaInstitucional>}
      {consulta.siguienteCursor && <button className="button button-outline trabajo-history-load-more" type="button" onClick={consulta.cargarMas} disabled={consulta.cargandoMas}>
        {consulta.cargandoMas ? 'Cargando eventos…' : 'Cargar eventos anteriores'}
      </button>}
      {consulta.estado === 'listo' && <p className="trabajo-history-note">
        {consulta.metadatos?.nota ?? (consulta.metadatos?.completa
          ? 'Se muestran los acontecimientos registrados en el historial.'
          : 'Historial parcial: solo se muestran acontecimientos respaldados por evidencia disponible; no se reconstruyen transiciones ausentes.')}
      </p>}
    </section>
  );
}

const normalizarNombreTutor = (nombre) => nombre.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es').trim();

function FiltroTutor({ tutores, valor, alCambiar }) {
  const [busqueda, establecerBusqueda] = useState('');
  const [apertura, establecerApertura] = useState(null);
  const [indiceActivo, establecerIndiceActivo] = useState(-1);
  const abierto = apertura !== null;
  const nombre = valor ? tutores.find(({ id }) => id === valor)?.nombre ?? 'Tutor seleccionado' : '';
  const termino = normalizarNombreTutor(busqueda);
  const coincidencias = tutores.filter((tutor) => normalizarNombreTutor(tutor.nombre).includes(termino));
  const todos = { id: '', nombre: 'Todos los tutores' };
  const opciones = termino ? [...coincidencias, todos] : [todos, ...coincidencias];
  const idOpcion = (indice) => `trabajos-api-tutor-opcion-${indice}`;
  const opcionActiva = abierto && opciones[indiceActivo] ? idOpcion(indiceActivo) : undefined;

  useEffect(() => {
    if (opcionActiva) document.getElementById(opcionActiva)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [opcionActiva]);

  function abrir(campo) {
    const { top, bottom } = campo.getBoundingClientRect();
    const espacioDebajo = window.innerHeight - bottom;
    establecerApertura(espacioDebajo < 175 && top > espacioDebajo ? 'arriba' : 'abajo');
  }

  function cerrar() {
    establecerApertura(null);
    establecerBusqueda('');
    establecerIndiceActivo(-1);
  }

  function seleccionar(id) {
    alCambiar(id);
    cerrar();
  }

  function alPresionarTecla(evento) {
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      if (!abierto) abrir(evento.currentTarget);
      const avance = evento.key === 'ArrowDown' ? 1 : -1;
      establecerIndiceActivo((anterior) => anterior < 0 && avance < 0
        ? opciones.length - 1 : (anterior + avance + opciones.length) % opciones.length);
    } else if (abierto && evento.key === 'Enter' && opciones[indiceActivo]) {
      evento.preventDefault();
      seleccionar(opciones[indiceActivo].id);
    } else if (abierto && evento.key === 'Escape') {
      evento.preventDefault();
      cerrar();
    }
  }

  return (
    <div className="field trabajos-api-filtro-tutor">
      <label htmlFor="trabajos-api-tutor">Tutor</label>
      <div className="trabajos-api-tutor-campo">
        <input id="trabajos-api-tutor" className="input" role="combobox" type="text" autoComplete="off"
          aria-expanded={abierto} aria-autocomplete="list" aria-controls={abierto ? 'trabajos-api-tutores-lista' : undefined}
          aria-activedescendant={opcionActiva} value={abierto ? busqueda : nombre}
          placeholder={abierto ? 'Buscar tutor' : 'Todos'}
          onFocus={(evento) => abrir(evento.currentTarget)} onClick={(evento) => abrir(evento.currentTarget)}
          onBlur={cerrar} onKeyDown={alPresionarTecla}
          onChange={(evento) => {
            if (!abierto) abrir(evento.currentTarget);
            establecerBusqueda(evento.target.value);
            establecerIndiceActivo(-1);
          }} />
        <ChevronDown size={16} className="trabajos-api-tutor-flecha" aria-hidden="true" />
        {abierto && (
          <div className="trabajos-api-tutor-menu" data-apertura={apertura}>
            {coincidencias.length === 0 && <p role="status">{termino ? 'No se encontraron tutores.' : 'No hay tutores disponibles en este período.'}</p>}
            <ul id="trabajos-api-tutores-lista" role="listbox" aria-label="Tutores">
              {opciones.map(({ id, nombre: etiqueta }, indice) => (
                <li key={id} id={idOpcion(indice)} role="option" aria-selected={id === valor}
                  data-activa={indice === indiceActivo || undefined}
                  onMouseDown={(evento) => evento.preventDefault()} onClick={() => seleccionar(id)}>
                  {etiqueta}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function PaginaTrabajosApi() {
  const [parametros, establecerParametros] = useSearchParams();
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const leer = (clave, maximo = 160) => (parametros.get(clave) ?? '').slice(0, maximo);
  const busqueda = leer('buscar');
  const estadoFiltro = leer('estado', 40);
  const periodoFiltro = leer('periodo', 20);
  const carreraFiltro = leer('carrera', 30);
  const modalidadFiltro = leer('modalidad', 30);
  const tutorFiltro = leer('tutor').trim();
  const pagina = /^\d{1,6}$/.test(parametros.get('pagina') ?? '') ? Math.max(1, Number(parametros.get('pagina'))) : 1;
  const busquedaDiferida = usarValorDiferido(busqueda);

  const filtros = useMemo(() => ({
    pagina, limite: TRABAJOS_POR_PAGINA,
    ...(periodoFiltro && { periodo: periodoFiltro }),
    ...(busquedaDiferida.trim() && { buscar: busquedaDiferida.trim() }),
    ...(estadoFiltro && { estado: estadoFiltro }),
    ...(carreraFiltro && { carrera: carreraFiltro }),
    ...(modalidadFiltro && { modalidad: modalidadFiltro }),
    ...(tutorFiltro && { tutor: tutorFiltro }),
  }), [pagina, periodoFiltro, busquedaDiferida, estadoFiltro, carreraFiltro, modalidadFiltro, tutorFiltro]);
  const consultaApi = usarPaginaTrabajosApi(filtros);
  const filas = consultaApi.trabajos;
  const total = consultaApi.paginacion?.total ?? 0;
  const estados = consultaApi.filtros?.estados ?? [];
  const periodos = consultaApi.filtros?.periodos ?? [];
  const carreras = consultaApi.filtros?.carreras ?? [];
  const modalidades = consultaApi.filtros?.modalidades ?? [];
  const tutores = consultaApi.filtros?.tutores ?? [];
  const periodoVisible = periodoFiltro || consultaApi.filtros?.periodo || 'TODOS';

  const filtrosActivos = Boolean(busqueda || estadoFiltro || periodoFiltro || carreraFiltro || modalidadFiltro || tutorFiltro);
  const cambiarFiltro = (clave) => (valor) => {
    const siguientes = new URLSearchParams(parametros);
    if (valor) siguientes.set(clave, valor);
    else siguientes.delete(clave);
    siguientes.delete('pagina');
    establecerParametros(siguientes, { replace: true });
  };
  const establecerPagina = (valor) => {
    const siguientes = new URLSearchParams(parametros);
    if (valor > 1) siguientes.set('pagina', String(valor));
    else siguientes.delete('pagina');
    establecerParametros(siguientes, { replace: true });
  };
  const limpiar = () => establecerParametros({}, { replace: true });

  return (
    <div className="trabajos-page">
      <header className="trabajos-api-cabecera" id="trabajos-api-inicio" tabIndex={-1}>
        <h1>Trabajos de titulación</h1>
        <div className="field trabajos-api-buscador">
          <label htmlFor="trabajos-api-busqueda">Buscar trabajo, estudiante, tutor o evaluador</label>
          <input id="trabajos-api-busqueda" className="input" type="search" maxLength={160} value={busqueda}
            onChange={(evento) => cambiarFiltro('buscar')(evento.target.value)} placeholder="Código, título, carrera o nombre" />
        </div>
        <button className="button button-outline" type="button" onClick={consultaApi.recargar}>
          <RefreshCw size={16} aria-hidden="true" /> Actualizar
        </button>
      </header>

      <BotonSubirPagina visible={mostrarSubir} desplazarHasta={desplazarHasta}
        idInicio="trabajos-api-inicio" etiqueta="Volver arriba del listado de trabajos" />

      <section className="trabajos-filters" aria-labelledby="trabajos-api-filtros">
        <header>
          <h2 id="trabajos-api-filtros">Filtros</h2>
          <span className="trabajos-result-count" aria-live="polite">{consultaApi.actualizando ? 'Actualizando…' : `${total} ${total === 1 ? 'trabajo' : 'trabajos'}`}</span>
        </header>
        <div className="trabajos-api-filtros-campos">
          <div className="field">
            <label htmlFor="trabajos-api-periodo">Período académico</label>
            <SelectorPeriodo id="trabajos-api-periodo" valor={periodoVisible} periodos={periodos} alCambiar={cambiarFiltro('periodo')} />
          </div>
          <div className="field">
            <label htmlFor="trabajos-api-estado">Estado registrado</label>
            <select id="trabajos-api-estado" className="select" value={estadoFiltro} onChange={(evento) => cambiarFiltro('estado')(evento.target.value)}>
              <option value="">Todos</option>{estados.map((estado) => <option key={estado} value={estado}>{estadoLegible(estado)}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="trabajos-api-carrera">Carrera</label>
            <select id="trabajos-api-carrera" className="select" value={carreraFiltro} onChange={(evento) => cambiarFiltro('carrera')(evento.target.value)}>
              <option value="">Todas</option>{carreras.map(({ codigo, nombre }) => <option key={codigo} value={codigo}>{nombre}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="trabajos-api-modalidad">Modalidad</label>
            <select id="trabajos-api-modalidad" className="select" value={modalidadFiltro} onChange={(evento) => cambiarFiltro('modalidad')(evento.target.value)}>
              <option value="">Todas</option>{modalidades.map(({ codigo, nombre }) => <option key={codigo} value={codigo}>{nombre}</option>)}
            </select>
          </div>
          <FiltroTutor tutores={tutores} valor={tutorFiltro} alCambiar={cambiarFiltro('tutor')} />
        </div>
        {filtrosActivos && <div className="trabajos-api-filtros-acciones"><button className="button button-outline" type="button" onClick={limpiar}>Limpiar filtros</button></div>}
      </section>

      <EstadoCarga estado={consultaApi.estado} error={consultaApi.error} reintentar={consultaApi.recargar} />
      {consultaApi.estado === 'listo' && filas.length === 0 && (
        <EstadoVacio className="trabajos-empty card" icon={FileSearch} title={filtrosActivos ? 'No hay coincidencias' : 'No hay trabajos registrados'} description={filtrosActivos ? 'Cambia la búsqueda o los filtros.' : 'No hay expedientes para mostrar en el período actual.'} />
      )}
      {consultaApi.estado === 'listo' && filas.length > 0 && (
        <section className="trabajos-results" aria-labelledby="trabajos-api-listado">
          <div className="trabajos-results-heading"><h2 id="trabajos-api-listado">Expedientes</h2></div>
          <div className="trabajos-card-grid">
            {filas.map((trabajo) => {
              const tutor = trabajo.tutores.find(({ finalizadoEn }) => finalizadoEn === null);
              const progreso = progresoVerificadoTrabajo(trabajo);
              const codigo = codigoVisibleTrabajo(trabajo.codigo);
              const estado = estadoLegible(trabajo.estado);
              const estudiantes = trabajo.estudiantes.map(nombre).join(' / ') || 'Sin estudiantes asociados';
              const nombreTutor = tutor ? nombre(tutor) : 'Sin tutor activo registrado';
              const tribunal = datosTribunal(trabajo);
              const rubrica = trabajo.rubrica ? `${trabajo.rubrica} · ${trabajo.versionRubrica ?? 'versión no indicada'}` : 'Sin versión asociada';
              return (
                <article className="trabajo-list-card" key={trabajo.id}>
                  <header className="trabajo-list-encabezado">
                    <h3 title={trabajo.titulo}>{trabajo.titulo}</h3>
                    <InsigniaEstado estado={estado} title={estado}>
                      <span className="trabajo-list-texto-acotado">{estado}</span>
                    </InsigniaEstado>
                  </header>
                  <div className="trabajo-list-main">
                    <div className="trabajo-list-tags">
                      <span title={trabajo.carrera}>{trabajo.carrera}</span>
                      <span title={trabajo.modalidad}>{trabajo.modalidad}</span>
                      <span className="trabajo-list-tag-periodo" title={trabajo.periodo}>{trabajo.periodo}</span>
                      {codigo && <span className="trabajo-list-tag-codigo" title={codigo}>{codigo}</span>}
                    </div>
                  </div>
                  <div className="trabajo-list-people">
                    <div><span className="trabajo-list-label"><UsersRound size={16} /> Estudiantes</span><strong className="trabajo-list-texto-acotado" title={estudiantes}>{estudiantes}</strong></div>
                    <div><span className="trabajo-list-label"><UserRound size={16} /> Tutor activo</span><strong className="trabajo-list-texto-acotado" title={nombreTutor}>{nombreTutor}</strong></div>
                  </div>
                  <div className="trabajo-list-tribunal"><span className="trabajo-list-label"><UsersRound size={16} /> Tribunal confirmado</span><span className="trabajo-list-texto-acotado" title={tribunal}>{tribunal}</span></div>
                  <footer>
                    <div className="trabajo-stage-progress">
                      <div className="trabajo-list-avance">
                        {trabajo.versionFlujo > 1
                          ? <span className="trabajo-list-texto-acotado">Flujo v{trabajo.versionFlujo} · consulte los hitos en el expediente</span>
                          : <>
                            <span className="trabajo-list-texto-acotado"><strong>Progreso verificado: {progreso.porcentaje}%</strong> · {progreso.confirmados} de {progreso.total} hitos</span>
                            <progress value={progreso.porcentaje} max="100" aria-label={`Progreso verificado ${progreso.porcentaje}%`} title="El avance cuenta únicamente los hitos respaldados por estados registrados." />
                          </>}
                      </div>
                      <span className="trabajo-list-rubrica" title={rubrica}><strong>Rúbrica:</strong> {rubrica}</span>
                      <span className="trabajo-list-texto-acotado">Evaluaciones escritas cerradas: <strong>{trabajo.escritasCerradas}</strong> · Sesiones: <strong>{trabajo.sesiones.length}</strong></span>
                    </div>
                    <EnlaceConsulta className="button button-outline" to={`/trabajos/${trabajo.id}`} vistaIndependiente>Ver expediente <ArrowRight size={17} aria-hidden="true" /></EnlaceConsulta>
                  </footer>
                </article>
              );
            })}
          </div>
          <Paginador paginacion={consultaApi.paginacion} alCambiar={establecerPagina} deshabilitado={consultaApi.actualizando} etiqueta="Páginas de trabajos" />
        </section>
      )}
    </div>
  );
}

function IdentidadEstudianteTrabajo({ trabajo, estudiante }) {
  const estado = trabajo.estadosEstudiantes?.find(({ idEstudiante }) => idEstudiante === estudiante.id)?.estado;
  return (
    <div className="trabajo-estudiante-identidad">
      <span className="avatar" aria-hidden="true">{nombre(estudiante).charAt(0)}</span>
      <div>
        <strong>{nombre(estudiante)}</strong>
        <div className="trabajo-estudiante-estado">
          <small>{`Autoría ${estudiante.ordenAutoria}`}</small>
          {estado && <InsigniaEstado estado={estadoLegible(estado)} />}
        </div>
      </div>
    </div>
  );
}

export function PaginaDetalleTrabajoApi() {
  const { idTrabajo } = useParams();
  const [parametros] = useSearchParams();
  const [seccionResaltada, establecerSeccionResaltada] = useState('');
  const temporizadorResaltado = useRef(null);
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const [estudianteActa, establecerEstudianteActa] = useState(null);
  const [idResultado, establecerIdResultado] = useState(null);
  const [elegirResultado, establecerElegirResultado] = useState(false);
  const independiente = parametros.get('vista') === 'independiente';
  const volver = <BotonVolver respaldo="/trabajos" cerrarPestana={independiente} />;
  const consultaTrabajo = usarTrabajoApi(idTrabajo);
  const trabajo = consultaTrabajo.trabajo;
  const puedeConsultarEvaluaciones = Boolean(trabajo?.idVersionRubrica && trabajo.estadoTribunal === 'CONFIRMADO');
  const consultaEvaluaciones = usarEvaluacionesTrabajoApi(puedeConsultarEvaluaciones ? trabajo.id : null);

  useEffect(() => () => window.clearTimeout(temporizadorResaltado.current), []);

  function irASeccion(id) {
    const destino = document.getElementById(id);
    const barra = document.getElementById('trabajo-detalle-inicio');
    if (!destino || !barra) return;
    const margenSuperior = (Number.parseFloat(window.getComputedStyle(barra).top) || 0) + barra.offsetHeight + 12;
    const top = window.scrollY + destino.getBoundingClientRect().top - margenSuperior;
    desplazarHasta(top, () => destino.focus({ preventScroll: true }));
    window.clearTimeout(temporizadorResaltado.current);
    establecerSeccionResaltada(id);
    temporizadorResaltado.current = window.setTimeout(() => establecerSeccionResaltada(''), 2400);
  }

  if (consultaTrabajo.estado !== 'listo') return (
    <div className="trabajo-detail-page">
      <div className="trabajo-detalle-retorno">{volver}</div>
      <EncabezadoPagina title="Expediente de trabajo" />
      <EstadoCarga estado={consultaTrabajo.estado} error={consultaTrabajo.error} reintentar={consultaTrabajo.recargar} />
    </div>
  );

  const resultadosPorEstudiante = new Map(
    consultaEvaluaciones.estado === 'listo'
      ? consultaEvaluaciones.consolidacion.estudiantes.map((resultado) => [resultado.estudiante.id, resultado])
      : [],
  );
  const resultadoSeleccionado = resultadosPorEstudiante.get(idResultado);
  const estudiantesConResultado = trabajo.estudiantes.filter(({ id }) => resultadosPorEstudiante.has(id));
  const tutoresActivos = trabajo.tutores.filter(({ finalizadoEn }) => finalizadoEn === null);
  const tutoresAnteriores = trabajo.tutores.filter(({ finalizadoEn }) => finalizadoEn !== null);

  const etapasConsolidadas = consultaEvaluaciones.estado === 'listo'
    ? (consultaEvaluaciones.consolidacion.estudiantes[0]?.etapas ?? [])
    : [];
  const etapaEscrita = etapasConsolidadas.find(
    (e) => e.alcance === 'TRABAJO_COMPARTIDO' || e.tipo === 'ESCRITA' || e.codigo === 'ESC' || e.nombre.toLowerCase().includes('escrit'),
  );
  const revisionEscritaCompleta = Boolean(puedeConsultarEvaluaciones && etapaEscrita?.estado === 'COMPLETA');
  const estudiantesConSustentacionHabilitada = trabajo.estudiantes.filter(({ id }) => {
    const etapas = resultadosPorEstudiante.get(id)?.etapas ?? [];
    const tieneEtapaOral = etapas.some(({ tipo, alcance }) => tipo === 'ORAL' && alcance === 'ESTUDIANTE_INDIVIDUAL');
    if (!tieneEtapaOral || trabajo.estadoProceso === 'FINALIZADO') return false;

    const sesionesVigentes = (trabajo.sesiones ?? []).filter(({ estado, participantes }) =>
      estado !== 'CANCELADA' && participantes.includes(id));
    return sesionesVigentes.length === 1 || (sesionesVigentes.length === 0 && trabajo.oralSinSesion === true);
  });
  const evaluacionOralHabilitada = estudiantesConSustentacionHabilitada.length > 0;
  const rutaEvaluacion = `/evaluaciones/${trabajo.id}`;
  const destinoEvaluacion = !evaluacionOralHabilitada
    ? `${rutaEvaluacion}/escrita`
    : trabajo.estudiantes.length === 1
      ? `${rutaEvaluacion}/oral/${estudiantesConSustentacionHabilitada[0].id}`
      : rutaEvaluacion;
  const origenEvaluacion = independiente ? origenConsultaValido(parametros.get('volver')) : null;
  const enlaceEvaluacion = `${destinoEvaluacion}?${new URLSearchParams({
    vista: 'independiente', volver: origenEvaluacion ?? '/trabajos',
  })}`;

  return (
    <div className="pagina-detalle-trabajo trabajo-detail-page">
      <div className="trabajo-detalle-retorno" id="trabajo-detalle-inicio" tabIndex={-1}>
        {volver}
        {puedeConsultarEvaluaciones && (
          <Link className="button button-primary" to={enlaceEvaluacion} target="_blank" rel="noopener">
            <BookOpenCheck size={17} aria-hidden="true" />
            {evaluacionOralHabilitada ? 'Evaluación oral' : 'Evaluación escrita'}
          </Link>
        )}
      </div>
      <EncabezadoPagina
        title={trabajo.titulo}
        description={codigoVisibleTrabajo(trabajo.codigo) || undefined}
      />

      <BotonSubirPagina visible={mostrarSubir} desplazarHasta={desplazarHasta}
        idInicio="trabajo-detalle-inicio" etiqueta="Volver arriba del expediente" />

      {estudianteActa && <ModalRequisitosActa trabajoId={trabajo.id} estudiante={estudianteActa} alCerrar={() => establecerEstudianteActa(null)} />}
      {resultadoSeleccionado && (
        <ModalResultadoTrabajo trabajo={trabajo} resultado={resultadoSeleccionado} alCerrar={() => establecerIdResultado(null)} />
      )}

      <section className="trabajo-kpi-grid" aria-label="Resumen del expediente">
        <article className="trabajo-kpi-interactivo">
          <button type="button" className="trabajo-kpi-accion" aria-controls="trabajo-api-seccion-estudiantes" onClick={() => irASeccion('trabajo-api-seccion-estudiantes')}>
            <UsersRound size={20} aria-hidden="true" /><span>Estudiantes</span><strong>{trabajo.estudiantes.length}</strong><small>Asociados al trabajo</small>
            <ArrowRight className="trabajo-kpi-flecha" size={16} aria-hidden="true" />
          </button>
        </article>
        <article className="trabajo-kpi-interactivo">
          <button type="button" className="trabajo-kpi-accion" aria-controls="trabajo-api-seccion-tribunal" onClick={() => irASeccion('trabajo-api-seccion-tribunal')}>
            <UsersRound size={20} aria-hidden="true" /><span>Tribunal confirmado</span><strong>{trabajo.miembrosTribunal.length}</strong><small>{estadoAcademicoLegible(trabajo.estadoTribunal, 'Sin asignación activa')}</small>
            <ArrowRight className="trabajo-kpi-flecha" size={16} aria-hidden="true" />
          </button>
        </article>
        {trabajo.idVersionRubrica ? (
          <article className="trabajo-kpi-interactivo">
            <BotonPdf className="trabajo-kpi-accion" etiqueta={`Abrir rúbrica en blanco ${trabajo.versionRubrica ?? ''}`.trim()}
              obtenerPdf={() => obtenerPdfVersionRubrica(trabajo.idVersionRubrica)}>
              <BookOpenCheck size={20} aria-hidden="true" /><span>Versión de rúbrica</span><strong>{trabajo.versionRubrica ?? 'Versión asignada'}</strong>
              <small>{estadoAcademicoLegible(trabajo.estadoVersionRubrica, 'Abrir PDF en blanco')}</small>
              <ArrowRight className="trabajo-kpi-flecha" size={16} aria-hidden="true" />
            </BotonPdf>
          </article>
        ) : <article><BookOpenCheck size={20} aria-hidden="true" /><span>Versión de rúbrica</span><strong>Sin fijar</strong><small>Sin versión asociada</small></article>}
        <article><CalendarClock size={20} /><span>Sustentación</span><strong>{estadoAcademicoLegible(trabajo.programacion?.estado, 'Sin programación')}</strong><small>{trabajo.programacion ? `${trabajo.programacion.fechaProgramada} · ${trabajo.programacion.horaProgramada}` : 'No hay registro asociado'}</small></article>
      </section>

      <div className="trabajo-detail-columns">
        <section className="trabajo-detail-card" aria-labelledby="trabajo-api-identificacion">
          <header><h2 id="trabajo-api-identificacion">Identificación académica</h2><GraduationCap size={22} aria-hidden="true" /></header>
          <dl className="trabajo-detail-list trabajo-identificacion-lista">
            <div>
              <dt>Carrera</dt>
              <dd><span className="trabajo-identificacion-valor">{trabajo.carrera}</span>
                {trabajo.codigoCarrera && <span className="trabajo-identificacion-codigo">{trabajo.codigoCarrera}</span>}
              </dd>
            </div>
            <div>
              <dt>Modalidad</dt>
              <dd><span className="trabajo-identificacion-valor">{trabajo.modalidad}</span>
                {trabajo.codigoModalidad && <span className="trabajo-identificacion-codigo">{trabajo.codigoModalidad}</span>}
              </dd>
            </div>
            <div><dt>Período académico</dt><dd><span className="trabajo-identificacion-valor">{trabajo.periodo}</span></dd></div>
            <div>
              <dt>Rúbrica y versión fijada</dt>
              <dd>{trabajo.idVersionRubrica ? (
                <>
                  <span className="trabajo-identificacion-valor">{trabajo.rubrica ?? 'Rúbrica sin nombre'}</span>
                  <div className="trabajo-identificacion-meta">
                    <span className="trabajo-identificacion-codigo">{trabajo.versionRubrica ?? 'Versión no indicada'}</span>
                    {trabajo.estadoVersionRubrica && <InsigniaEstado estado={trabajo.estadoVersionRubrica}>{estadoAcademicoLegible(trabajo.estadoVersionRubrica)}</InsigniaEstado>}
                  </div>
                </>
              ) : 'No hay una versión fijada en el registro.'}</dd>
            </div>
            <div className="trabajo-identificacion-tutores">
              <dt>Tutores registrados</dt>
              <dd>
                {tutoresActivos.length === 0 && tutoresAnteriores.length === 0 && <p>No hay tutor registrado.</p>}
                {tutoresActivos.map((tutor) => (
                  <div className="trabajo-identificacion-tutor" key={tutor.idAsignacion}>
                    <div className="trabajo-identificacion-meta">
                      <span className="trabajo-identificacion-valor">{nombre(tutor)}</span><InsigniaEstado tono="success">Tutor activo</InsigniaEstado>
                    </div>
                    {tutor.carrera && <span className="trabajo-identificacion-secundario">{tutor.carrera}</span>}
                  </div>
                ))}
                {tutoresAnteriores.map((tutor) => (
                  <div className="trabajo-identificacion-tutor trabajo-identificacion-meta" key={tutor.idAsignacion}>
                    <span className="trabajo-identificacion-valor">{nombre(tutor)}</span><InsigniaEstado tono="neutral">Asignación finalizada</InsigniaEstado>
                  </div>
                ))}
              </dd>
            </div>
          </dl>
        </section>

        <section id="trabajo-api-seccion-estudiantes" tabIndex={-1} aria-labelledby="trabajo-api-participantes"
          className={`trabajo-detail-card trabajo-estudiantes-panel${seccionResaltada === 'trabajo-api-seccion-estudiantes' ? ' trabajo-seccion-resaltada' : ''}`}>
          <header><h2 id="trabajo-api-participantes">Estudiantes</h2><UsersRound size={22} aria-hidden="true" /></header>
          <div className="trabajo-participant-list">
            {trabajo.estudiantes.map((estudiante) => (
              <article key={estudiante.id}>
                <IdentidadEstudianteTrabajo trabajo={trabajo} estudiante={estudiante} />
                <div className="trabajo-estudiante-recursos">
                  <RubricasPdfEstudiante trabajo={trabajo} estudiante={estudiante} agrupar />
                  <div className="trabajo-estudiante-acciones">
                    {resultadosPorEstudiante.has(estudiante.id) && (
                      <button className="button button-sm button-outline" type="button" aria-haspopup="dialog"
                        aria-label={`Ver resultado de ${nombre(estudiante)}`} onClick={() => establecerIdResultado(estudiante.id)}>
                        Ver resultado
                      </button>
                    )}
                    <button className="button button-sm button-outline" type="button" aria-haspopup="dialog"
                      aria-label={`Consultar acta de ${nombre(estudiante)}`} onClick={() => establecerEstudianteActa(estudiante)}>
                      Consultar acta
                    </button>
                  </div>
                </div>
              </article>
            ))}
            {trabajo.estudiantes.length === 0 && <p>No hay estudiantes asociados a este trabajo.</p>}
          </div>
        </section>
      </div>

      <AvanceTrabajoApi trabajo={trabajo} consultaEvaluaciones={consultaEvaluaciones} />

      <section id="trabajo-api-seccion-tribunal" tabIndex={-1} aria-labelledby="trabajo-api-tribunal"
        className={`trabajo-tribunal-panel${seccionResaltada === 'trabajo-api-seccion-tribunal' ? ' trabajo-seccion-resaltada' : ''}`}>
        <header><div><span className="section-kicker">Relación de tribunal</span><h2 id="trabajo-api-tribunal">Miembros confirmados</h2><p>{trabajo.estadoTribunal ? estadoAcademicoLegible(trabajo.estadoTribunal) : 'No existe una asignación activa registrada.'}</p></div></header>
        {trabajo.miembrosTribunal.length ? (
          <TarjetasMiembrosConfirmados miembros={trabajo.miembrosTribunal} consultaEvaluaciones={consultaEvaluaciones} />
        ) : (
          <AlertaInstitucional tono="warning" titulo="Sin tribunal confirmado">{trabajo.estadoTribunal === 'BORRADOR' ? 'La propuesta todavía no está confirmada; no se presenta como tribunal activo.' : 'GENARES consulta la asignación confirmada cuando la proporciona el sistema responsable.'}</AlertaInstitucional>
        )}
      </section>

      <section className="trabajo-detail-card" aria-labelledby="trabajo-api-programacion">
        <header><div><span className="section-kicker">Cronograma</span><h2 id="trabajo-api-programacion">Programación de sustentación</h2></div><CalendarClock size={22} aria-hidden="true" /></header>
        {trabajo.programacion ? (
          <dl className="trabajo-detail-list">
            <div><dt>Estado</dt><dd>{estadoAcademicoLegible(trabajo.programacion.estado)}</dd></div><div><dt>Fecha y hora</dt><dd>{trabajo.programacion.fechaProgramada} · {trabajo.programacion.horaProgramada}</dd></div>
            <div><dt>Sala</dt><dd>{trabajo.programacion.sala}</dd></div><div><dt>Duración estimada</dt><dd>{trabajo.programacion.duracionEstimadaMinutos} minutos</dd></div>
          </dl>
        ) : (
          <div className="trabajo-programacion-vacia">
            <p>No hay una programación asociada a este trabajo.</p>
            {!revisionEscritaCompleta && (
              <p className="trabajo-api-description">
                La programación de sustentación requiere que ambos evaluadores del tribunal confirmado hayan cerrado su evaluación escrita.
              </p>
            )}
          </div>
        )}
        {trabajo.programacion ? (
          <div className="trabajo-api-actions">
            <Link className="button button-primary" to={`/cronograma?buscar=${encodeURIComponent(trabajo.codigo)}`}>
              <CalendarClock size={16} aria-hidden="true" /> Ver en cronograma
            </Link>
          </div>
        ) : revisionEscritaCompleta ? (
          <div className="trabajo-api-actions">
            <Link className="button button-primary" to={`/cronograma?trabajoId=${trabajo.id}&nueva=1`}>
              <CalendarClock size={16} aria-hidden="true" /> Programar sustentación
            </Link>
          </div>
        ) : null}
      </section>

      {puedeConsultarEvaluaciones && consultaEvaluaciones.estado === 'listo' && (
        <section className="trabajo-detail-card trabajo-etapas-resultados" aria-labelledby="trabajo-api-evaluaciones">
          <header>
            <div><span className="section-kicker">Consulta desde Evaluaciones</span><h2 id="trabajo-api-evaluaciones">Etapas y resultados</h2></div>
            {estudiantesConResultado.length === 1 && <EnlaceResultadoTrabajo trabajoId={trabajo.id} estudiante={estudiantesConResultado[0]} />}
            {estudiantesConResultado.length > 1 && (
              <button className="trabajo-acceso-resultado" type="button" aria-haspopup="dialog"
                aria-label="Elegir estudiante para abrir resultados" title="Abrir resultados"
                onClick={() => establecerElegirResultado(true)}><ArrowUpRight size={18} aria-hidden="true" /></button>
            )}
          </header>
          {elegirResultado && (
            <ModalFormularioCatalogo abierto titulo="Resultados por estudiante" etiquetaSeccion="" alCerrar={() => establecerElegirResultado(false)}>
              <ul>
                {estudiantesConResultado.map((estudiante) => (
                  <li key={estudiante.id}>{nombre(estudiante)} <EnlaceResultadoTrabajo trabajoId={trabajo.id} estudiante={estudiante} /></li>
                ))}
              </ul>
            </ModalFormularioCatalogo>
          )}
          <p className="trabajo-api-description">Los estados, pendientes y calificaciones corresponden a las evaluaciones registradas.</p>
          {etapasConsolidadas.map((etapa) => (
            <div className="trabajo-api-stage" key={etapa.id}>
              <div className="trabajo-etapa-encabezado">
                <strong>{etapa.orden}. {nombreEtapaResultado(etapa)}</strong>
                <span>{estadoAcademicoLegible(etapa.estado)}</span>
              </div>
              <AccesosRubricasCerradas trabajo={trabajo} etapa={etapa} resultados={resultadosPorEstudiante} />
            </div>
          ))}
        </section>
      )}
      {puedeConsultarEvaluaciones && consultaEvaluaciones.estado === 'error' && (
        <AlertaInstitucional tono="warning" titulo="No se pudieron consultar las evaluaciones">
          {consultaEvaluaciones.error?.message || 'No fue posible consultar las evaluaciones disponibles.'}{' '}
          <button className="button button-sm button-outline" type="button" onClick={() => { void consultaEvaluaciones.recargar().catch(() => {}); }}>Reintentar</button>
        </AlertaInstitucional>
      )}
      {!puedeConsultarEvaluaciones && <AlertaInstitucional tono="info" titulo="Evaluaciones no disponibles para este expediente">La consulta requiere una versión de rúbrica fijada y un tribunal confirmado. Los datos faltantes no se completan automáticamente.</AlertaInstitucional>}
      <TrazabilidadTrabajoApi trabajoId={trabajo.id} />
    </div>
  );
}

function TarjetasMiembrosConfirmados({ miembros, consultaEvaluaciones }) {
  const consultaLista = consultaEvaluaciones.estado === 'listo';
  const evaluacionesPorMiembro = new Map();
  for (const { evaluaciones } of etapasConsolidacion(consultaLista ? consultaEvaluaciones.consolidacion : null)) {
    for (const evaluacion of evaluaciones) {
      const existentes = evaluacionesPorMiembro.get(evaluacion.idMiembroTribunal) ?? new Map();
      existentes.set(evaluacion.id, evaluacion);
      evaluacionesPorMiembro.set(evaluacion.idMiembroTribunal, existentes);
    }
  }

  return (
    <div className="trabajo-evaluator-grid trabajo-miembros-confirmados">
      {miembros.map((miembro) => {
        const registros = [...(evaluacionesPorMiembro.get(miembro.idMiembroTribunal)?.values() ?? [])];
        const cerradas = registros.filter(({ estado }) => estado === 'CERRADA').length;
        const borradores = registros.filter(({ estado }) => estado === 'BORRADOR').length;
        return (
          <article key={miembro.idMiembroTribunal}>
            <div className="trabajo-evaluator-heading">
              <span className="trabajo-evaluator-index">{String(miembro.posicion).padStart(2, '0')}</span>
              <div><small>Miembro del tribunal</small><strong>{nombre(miembro)}</strong></div>
              <InsigniaEstado tono="success" className="trabajo-miembro-confirmado">Confirmado</InsigniaEstado>
            </div>
            <div className="trabajo-evaluator-registros">
              {consultaLista ? (
                <>
                  <InsigniaEstado tono="neutral">{`${registros.length} ${registros.length === 1 ? 'registro' : 'registros'}`}</InsigniaEstado>
                  <small>{`${cerradas} cerradas · ${borradores} borradores registrados`}</small>
                </>
              ) : <small>{consultaEvaluaciones.estado === 'cargando' ? 'Consultando evaluaciones…' : 'Evaluaciones no disponibles'}</small>}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function nombreEtapaResultado(etapa) {
  if (etapa.tipo === 'ESCRITA') return 'Escrita';
  if (etapa.tipo === 'ORAL') return 'Oral';
  return etapa.nombre;
}

function AccesosRubricasCerradas({ trabajo, etapa, resultados }) {
  const { pathname, search } = useLocation();
  const miembros = new Map(trabajo.miembrosTribunal.map((miembro) => [miembro.idMiembroTribunal, miembro]));
  const compartida = etapa.alcance === 'TRABAJO_COMPARTIDO';
  if (compartida ? !['ESCRITA', 'PERSONALIZADA'].includes(etapa.tipo)
    : etapa.alcance !== 'ESTUDIANTE_INDIVIDUAL' || !['ORAL', 'PERSONALIZADA'].includes(etapa.tipo)) return null;
  const vistas = new Map();
  for (const resultado of resultados.values()) {
    const etapaEstudiante = resultado.etapas.find(({ id }) => id === etapa.id);
    for (const evaluacion of etapaEstudiante?.evaluaciones ?? []) {
      if (evaluacion.estado !== 'CERRADA' || !evaluacion.idMiembroTribunal) continue;
      const estudiante = resultado.estudiante;
      const miembro = etapaEstudiante.evaluadoresEsperados?.find(({ idMiembroTribunal }) =>
        idMiembroTribunal === evaluacion.idMiembroTribunal) ?? miembros.get(evaluacion.idMiembroTribunal);
      const ruta = compartida ? 'escrita' : `oral/${estudiante.id}`;
      const parametros = new URLSearchParams({
        etapa: etapa.id, evaluador: evaluacion.idMiembroTribunal,
        vista: 'independiente', modo: 'consulta', volver: `${pathname}${search}`,
      });
      const destino = `/evaluaciones/${trabajo.id}/${ruta}?${parametros}`;
      vistas.set(destino, {
        evaluador: miembro ? nombre(miembro) : 'Miembro del tribunal',
        estudiante: !compartida && trabajo.estudiantes.length > 1 ? nombre(estudiante) : '',
      });
    }
  }
  if (!vistas.size) return null;
  return <ul className="trabajo-rubricas-cerradas">
    {[...vistas].map(([destino, { evaluador, estudiante }]) => <li key={destino}>
      <span>{evaluador}{estudiante && ` / ${estudiante}`}</span>
      <Link to={destino} target="_blank" rel="noopener noreferrer" className="button button-sm button-outline"
        aria-label={`Ver rúbrica calificada de ${evaluador}${estudiante ? ` para ${estudiante}` : ''} en otra pestaña`}>
        Ver rúbrica calificada <ArrowUpRight size={15} aria-hidden="true" />
      </Link>
    </li>)}
  </ul>;
}

function EnlaceResultadoTrabajo({ trabajoId, estudiante }) {
  return (
    <EnlaceConsulta className="trabajo-acceso-resultado"
      to={`/resultados/${trabajoId}/${estudiante.id}`}
      aria-label={`Abrir resultados de ${nombre(estudiante)} en otra pestaña`} title="Abrir resultados">
      <ArrowUpRight size={18} aria-hidden="true" />
    </EnlaceConsulta>
  );
}

function ModalResultadoTrabajo({ trabajo, resultado, alCerrar }) {
  const notaFinal = resultado.resultadoFinal;
  const miembros = new Map(trabajo.miembrosTribunal.map((miembro) => [miembro.idMiembroTribunal, nombre(miembro)]));
  return (
    <ModalFormularioCatalogo abierto titulo="Resultado individual" descripcion={nombre(resultado.estudiante)} etiquetaSeccion=""
      className="trabajo-resultado-modal" alCerrar={alCerrar}
      accionCabecera={<EnlaceResultadoTrabajo trabajoId={trabajo.id} estudiante={resultado.estudiante} />}
      acciones={<button className="button button-outline" type="button" onClick={alCerrar}>Cerrar</button>}>
      <div className="trabajo-resultado-resumen">
        <span>Calificación final de consulta</span>
        <strong>{notaFinal ? `${notaFinal.calificacion} / ${notaFinal.calificacionMaxima}` : 'Sin calificación final'}</strong>
        <InsigniaEstado tono={notaFinal ? 'success' : 'neutral'}>{etiquetaEstadoResultado(resultado.estado)}</InsigniaEstado>
      </div>
      {resultado.etapas.length > 0 && (
        <section>
          <h3>Evaluación por etapa</h3>
          <ul className="trabajo-resultado-etapas">
            {resultado.etapas.map((etapa) => (
              <li key={etapa.id}>
                <div className="trabajo-resultado-etapa">
                  <div><strong>{nombreEtapaResultado(etapa)}</strong><small>{estadoAcademicoLegible(etapa.estado)}{etapa.porcentaje != null ? ` · Peso ${Number(etapa.porcentaje)} %` : ''}</small></div>
                  <span>{etapa.promedioEtapa?.presentado != null ? `Promedio ${etapa.promedioEtapa.presentado} / ${etapa.calificacionMaxima}` : 'Sin promedio'}</span>
                </div>
                <dl className="trabajo-resultado-tribunal">
                  {(etapa.evaluadoresEsperados?.length ? etapa.evaluadoresEsperados : trabajo.miembrosTribunal).map((miembro) => {
                    const id = miembro.idMiembroTribunal;
                    const evaluacion = etapa.evaluaciones.find((registro) => registro.idMiembroTribunal === id);
                    const nota = evaluacion?.calificacionUtilizada;
                    return <div key={id}>
                      <dt>{nombre(miembro) || miembros.get(id) || `Evaluador ${miembro.posicion}`}</dt>
                      <dd>{nota != null ? `${nota} / ${etapa.calificacionMaxima}`
                        : evaluacion?.estado === 'BORRADOR' ? 'Borrador · pendiente de confirmar'
                        : evaluacion?.estado === 'CERRADA' ? 'Sin nota disponible' : 'Sin evaluación registrada'}</dd>
                    </div>;
                  })}
                </dl>
              </li>
            ))}
          </ul>
        </section>
      )}
    </ModalFormularioCatalogo>
  );
}

function ModalRequisitosActa({ trabajoId, estudiante, alCerrar }) {
  const [consulta, establecerConsulta] = useState({ estado: 'cargando' });
  const [intento, establecerIntento] = useState(0);

  useEffect(() => {
    const controlador = new AbortController();
    consultarDocumentos(`/trabajos/${encodeURIComponent(trabajoId)}`, controlador.signal).then((contexto) => {
      const acta = contexto?.actas?.find(({ estudianteId }) => estudianteId === estudiante.id);
      const pendientes = acta?.pendientes;
      if (!Array.isArray(pendientes) || !pendientes.every((pendiente) => typeof pendiente === 'string')) throw new ErrorRespuestaApi();
      if (!controlador.signal.aborted) establecerConsulta({ estado: 'listo', pendientes, archivadas: acta.archivadas ?? [] });
    }).catch((error) => {
      if (!controlador.signal.aborted) establecerConsulta({ estado: 'error', error });
    });
    return () => controlador.abort();
  }, [trabajoId, estudiante.id, intento]);

  function reintentar() {
    establecerConsulta({ estado: 'cargando' });
    establecerIntento((actual) => actual + 1);
  }

  return (
    <ModalFormularioCatalogo abierto titulo="Acta del estudiante" descripcion={nombre(estudiante)} etiquetaSeccion=""
      className="trabajo-acta-modal" alCerrar={alCerrar}
      acciones={<button className="button button-outline" type="button" onClick={alCerrar}>Cerrar</button>}>
      {consulta.estado === 'cargando' && <p role="status">Consultando los requisitos del acta…</p>}
      {consulta.estado === 'error' && <AlertaInstitucional role="alert" tono="warning" titulo="No se pudieron consultar los requisitos del acta">
        {consulta.error?.status === 403 || consulta.error?.status === 401 ? <p>Tu perfil no tiene acceso a esta consulta.</p>
          : <button className="button button-sm button-outline" type="button" onClick={reintentar}>Reintentar</button>}
      </AlertaInstitucional>}
      {consulta.estado === 'listo' && (consulta.archivadas.length > 0 ? (
        <ul>
          {consulta.archivadas.map(({ id, numero, revision }) => <li key={id}>
            <BotonDocumentoPdf ruta={`/actas/${encodeURIComponent(id)}/pdf`}>
              Abrir acta {numero}{revision > 1 ? ` (revisión ${revision})` : ''}
            </BotonDocumentoPdf>
          </li>)}
        </ul>
      ) : consulta.pendientes.length > 0 ? (
        <section>
          <h3>Pendientes para generar el documento numerado</h3>
          <ul>{consulta.pendientes.map((pendiente) => <li key={pendiente}>{pendiente}</li>)}</ul>
        </section>
      ) : <p>Los requisitos están completos. El acta aún no está archivada.</p>)}
    </ModalFormularioCatalogo>
  );
}

function ConsultaTribunalTrabajo({ trabajo }) {
  return (
    <>
      <AlertaInstitucional titulo="Consulta de asignación">
        GENARES muestra la relación recibida del sistema responsable. La conformación y confirmación institucional del tribunal corresponde al sistema responsable; esta pantalla no modifica asignaciones.
      </AlertaInstitucional>
      <section className="trabajo-tribunal-panel">
        <header><div><h2>Asignación del tribunal</h2><p>{estadoAcademicoLegible(trabajo.estadoTribunal, 'Sin registro activo')}</p></div></header>
        {trabajo.miembrosTribunal.length ? <div className="trabajo-evaluator-grid">{trabajo.miembrosTribunal.map((miembro) => <article key={miembro.idMiembroTribunal}><div className="trabajo-evaluator-heading"><span className="trabajo-evaluator-index">{String(miembro.posicion).padStart(2, '0')}</span><div><small>Miembro confirmado</small><strong>{nombre(miembro)}</strong></div></div><InsigniaEstado tono="success">Confirmado</InsigniaEstado></article>)}</div>
          : <EstadoVacio title="No hay miembros confirmados" description={trabajo.estadoTribunal === 'BORRADOR' ? 'Existe una propuesta, pero no está confirmada.' : 'No hay un tribunal confirmado para este trabajo.'} />}
        <p>Fecha de confirmación: {trabajo.tribunalConfirmadoEn ? new Date(trabajo.tribunalConfirmadoEn).toLocaleString('es-EC') : 'No registrada'}</p>
      </section>
    </>
  );
}

export function PaginaTribunalTrabajoApi() {
  const { idTrabajo } = useParams();
  const consulta = usarTrabajoApi(idTrabajo);
  if (consulta.estado !== 'listo') return <div className="trabajo-detail-page"><EncabezadoPagina title="Tribunal del trabajo" breadcrumbs={[{ etiqueta: 'Trabajos', to: '/trabajos' }, 'Tribunal']} /><EstadoCarga estado={consulta.estado} error={consulta.error} reintentar={consulta.recargar} /></div>;
  const { trabajo } = consulta;
  return (
    <div className="trabajo-detail-page">
      <EncabezadoPagina title="Tribunal del trabajo" description={referenciaTrabajo(trabajo)} breadcrumbs={[{ etiqueta: 'Trabajos', to: '/trabajos' }, { etiqueta: trabajo.titulo, to: `/trabajos/${trabajo.id}` }, 'Tribunal']} actions={<BotonVolver respaldo={`/trabajos/${trabajo.id}`} />} />
      <ConsultaTribunalTrabajo trabajo={trabajo} />
    </div>
  );
}
