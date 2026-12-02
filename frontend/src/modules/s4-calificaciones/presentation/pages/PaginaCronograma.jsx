import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ban, CalendarDays, Clock3, FilePlus2, MapPin, Pencil, Printer, RefreshCw, Search, UsersRound, X } from 'lucide-react';
import { avisarCampoInvalido, DialogoGenares as Swal } from '../components/dialogos';
import { AlertaInstitucional, EncabezadoPagina, EnlaceConsulta } from '../components/interfaz';
import { Paginador } from '../components/Paginador';
import { ModalFormularioCatalogo } from '../components/ModalFormularioCatalogo';
import { ModalProgramacionMasiva } from '../components/ModalProgramacionMasiva';
import { BotonSubirPagina, usarDesplazamientoPagina } from '../components/DesplazamientoPagina';
import { fechaHoyInstitucional, HORARIO_PROGRAMACION_PREDETERMINADO, rangoRapidoCronograma } from '../../domain/horarioProgramacion';
import { codigoVisibleTrabajo, referenciaTrabajo } from '../../domain/etiquetasAcademicas';
import { usarConfirmacionCierre } from '../../domain/cambiosSinGuardar';
import { esUuidPostgres } from '../../infrastructure/repositories/uuidPostgres';
import {
  actualizarProgramacionApi,
  capacidadesProgramacionesApi,
  cambiarEstadoProgramacionApi,
  consultarDisponibilidadSalaApi,
  crearProgramacionApi,
  listarPaginaProgramacionesApi,
  listarTrabajosDisponiblesApi,
  obtenerImpresionProgramacionesApi,
} from '../services/programacionesApi';
import './cronograma.css';

const FILTROS_VACIOS = { carreras: [], periodos: [] };
export const CRONOGRAMA_POR_PAGINA = 25;
const TODOS_LOS_PERIODOS = 'TODOS';
const FILTROS_DE_FECHA = [
  { valor: '', etiqueta: 'Todas las fechas' },
  { valor: 'HOY', etiqueta: 'Hoy' },
  { valor: 'MANANA', etiqueta: 'Mañana' },
  { valor: 'SEMANA', etiqueta: 'Esta semana' },
];
const ESTADOS_FILTRO = new Set(['PROXIMA', 'EN_CURSO_O_PENDIENTE', 'CANCELADA']);
const FORMATO_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const MAXIMO_RESULTADOS_TRABAJO = 8;
const REQUISITOS_INICIALES = { confirmarAdvertencia: false, motivoExcepcion: '' };
const TITULOS_IMPEDIMENTO_PROGRAMACION = {
  EVALUACION_ORAL_INICIADA: 'Evaluación oral iniciada',
  ESTADO_NO_PROGRAMADO: 'La sustentación ya no se puede editar',
  LIMITE_SIMULTANEAS: 'Límite de sustentaciones alcanzado',
  SALA_OCUPADA: 'Sala ocupada',
  TRIBUNAL_OCUPADO: 'Tribunal ocupado',
  ESTUDIANTE_OCUPADO: 'Estudiante ocupado',
};
const nuevoFormulario = () => ({ fechaProgramada: fechaHoyInstitucional(), horaProgramada: '10:00', sala: '', duracionEstimadaMinutos: 60, motivo: '' });
const hayAlertaModal = () => Swal.isVisible() && Swal.getPopup()?.classList.contains('swal2-modal');

function avisarDisponibilidad(titulo, mensaje) {
  if (hayAlertaModal()) return;
  void Swal.fire({ icon: 'warning', title: titulo, text: mensaje, toast: true, position: 'top-end',
    timer: 5500, timerProgressBar: true, showConfirmButton: false, showCloseButton: true });
}

const textoBusquedaTrabajo = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

/**
 * Periodo que se envía a impresión y a trabajos disponibles: el elegido o el que aplicó el listado.
 * Antes de la primera respuesta se omite (todos, como antes).
 */
export function periodoEfectivoCronograma(periodoElegido, periodoAplicado) {
  if (periodoElegido) return periodoElegido;
  if (periodoAplicado === undefined) return '';
  return periodoAplicado ?? TODOS_LOS_PERIODOS;
}

function SelectorTrabajoCronograma({ campo, texto, alEscribir, alElegir, candidatos, total, cargando, error }) {
  const [abierto, establecerAbierto] = useState(false);
  const [posicion, establecerPosicion] = useState(null);
  const [indice, establecerIndice] = useState(-1);
  const opciones = candidatos.slice(0, MAXIMO_RESULTADOS_TRABAJO);
  const idOpcion = (i) => `cronograma-trabajo-opcion-${i}`;
  const opcionActiva = abierto && opciones[indice] ? idOpcion(indice) : undefined;

  useLayoutEffect(() => {
    if (!abierto || !campo.current) return undefined;
    const entrada = campo.current;
    const modal = entrada.closest('.modal-catalogo');
    function ubicar() {
      const rect = entrada.getBoundingClientRect();
      const limites = modal.getBoundingClientRect();
      if (rect.bottom <= limites.top || rect.top >= limites.bottom) {
        establecerPosicion(null);
        return;
      }
      const debajo = Math.min(window.innerHeight, limites.bottom) - rect.bottom - 12;
      const encima = rect.top - Math.max(0, limites.top) - 12;
      const arriba = debajo < 175 && encima > debajo;
      establecerPosicion({
        left: rect.left, width: rect.width, maxHeight: Math.min(280, arriba ? encima : debajo),
        ...(arriba ? { bottom: window.innerHeight - rect.top + 4 } : { top: rect.bottom + 4 }),
      });
    }
    ubicar();
    modal.addEventListener('scroll', ubicar, { passive: true });
    window.addEventListener('resize', ubicar);
    return () => {
      modal.removeEventListener('scroll', ubicar);
      window.removeEventListener('resize', ubicar);
    };
  }, [abierto, campo]);

  useEffect(() => {
    if (opcionActiva) document.getElementById(opcionActiva)?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }, [opcionActiva]);

  function cerrar() {
    establecerAbierto(false);
    establecerIndice(-1);
  }

  function seleccionar(id) {
    cerrar();
    alElegir(id);
  }

  function alPresionarTecla(evento) {
    if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      establecerAbierto(true);
      if (!opciones.length) return;
      const paso = evento.key === 'ArrowDown' ? 1 : -1;
      establecerIndice((anterior) => anterior < 0 && paso < 0 ? opciones.length - 1 : (anterior + paso + opciones.length) % opciones.length);
    } else if (abierto && evento.key === 'Escape') {
      evento.preventDefault();
      cerrar();
    } else if (abierto && evento.key === 'Enter') {
      evento.preventDefault();
      if (opciones[indice]) seleccionar(opciones[indice].idTrabajo);
    }
  }

  return (
    <div className="field">
      <label htmlFor="cronograma-buscar-trabajo">Buscar trabajo habilitado</label>
      <div className="cronograma-busqueda-trabajo">
        <input id="cronograma-buscar-trabajo" ref={campo} data-enfoque-inicial type="text" role="combobox"
          aria-autocomplete="list" aria-expanded={abierto} aria-controls={abierto ? 'cronograma-opciones-trabajo' : undefined}
          aria-activedescendant={opcionActiva} autoComplete="off" value={texto}
          onClick={() => establecerAbierto(true)} onBlur={cerrar} onKeyDown={alPresionarTecla}
          onChange={(evento) => { alEscribir(evento.target.value); establecerIndice(-1); establecerAbierto(true); }}
          placeholder="Código, título, carrera o estudiante" />
        {abierto && (
          <button className="cronograma-busqueda-cerrar" type="button" tabIndex={-1} aria-label="Cerrar lista de trabajos"
            title="Cerrar lista de trabajos" onMouseDown={(evento) => evento.preventDefault()}
            onClick={() => { cerrar(); campo.current?.focus({ preventScroll: true }); }}>
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      {abierto && posicion && (
        <div className="cronograma-trabajos-flotante" style={posicion}>
          {cargando ? <small role="status">Cargando trabajos…</small> : error ? <small role="alert">{error}</small>
            : !opciones.length && <small role="status">{total ? 'No se encontraron trabajos para esa búsqueda.' : 'No hay trabajos habilitados con estudiantes pendientes de programar.'}</small>}
          <ul id="cronograma-opciones-trabajo" className="cronograma-trabajos-encontrados" role="listbox" aria-label="Trabajos habilitados">
            {!cargando && !error && opciones.map((trabajo, i) => (
              <li key={trabajo.idTrabajo} id={idOpcion(i)} role="option" aria-selected={indice === i}
                onMouseDown={(evento) => evento.preventDefault()} onClick={() => seleccionar(trabajo.idTrabajo)}>
                <strong>{referenciaTrabajo(trabajo.trabajo)}</strong>
                <span>{trabajo.carrera.nombre} · {personaLista(trabajo.estudiantesPendientes)}</span>
              </li>
            ))}
          </ul>
          {!cargando && !error && candidatos.length > opciones.length && <small>Mostrando {opciones.length} de {candidatos.length}. Afina la búsqueda para encontrar el trabajo.</small>}
        </div>
      )}
    </div>
  );
}

function mostrarFecha(fecha) {
  if (!fecha) return '—';
  return new Date(`${fecha}T12:00:00`).toLocaleDateString('es-EC', { day: '2-digit', month: 'short', year: 'numeric' });
}

function nombre(persona) {
  return [persona?.nombres, persona?.apellidos].filter(Boolean).join(' ').trim();
}

function personaLista(personas) {
  return personas.length ? personas.map(nombre).join(', ') : 'Sin integrantes registrados';
}

function etiquetaEstado(estado) {
  return ({
    PROGRAMADA: 'Programada',
    PROXIMA: 'Programada',
    EN_SUSTENTACION: 'En curso o pendiente',
    EN_CURSO_O_PENDIENTE: 'En curso o pendiente',
    FINALIZADA: 'Finalizada',
    CANCELADA: 'Cancelada',
  })[estado] ?? estado;
}

function rangoEstimado(fecha, hora, duracionMinutos) {
  const [horas, minutos] = hora.split(':').map(Number);
  const inicio = new Date(`${fecha}T00:00:00`);
  inicio.setHours(horas, minutos, 0, 0);
  const fin = new Date(inicio.getTime() + duracionMinutos * 60_000);
  const horaFin = fin.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit', hour12: false });
  const diaFin = fin.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });
  const diaInicio = inicio.toLocaleDateString('es-EC', { day: '2-digit', month: 'short' });
  return `${hora}–${horaFin}${diaFin !== diaInicio ? ` (${diaFin})` : ''}`;
}

function nombreCarrera(filtros, id) {
  return filtros.carreras.find((carrera) => carrera.id === id)?.nombre ?? 'Todas las carreras';
}

function codigoPeriodo(filtros, id) {
  return filtros.periodos.find((periodo) => periodo.id === id)?.codigo ?? 'Todos los períodos';
}

export default function PaginaCronograma() {
  const [parametrosUrl, establecerParametrosUrl] = useSearchParams();
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const trabajoIdUrl = parametrosUrl.get('trabajoId') || '';
  const buscarUrl = parametrosUrl.get('buscar') || '';
  const nuevaUrl = parametrosUrl.get('nueva') === '1';
  const estadoUrl = parametrosUrl.get('estado');
  const estado = ESTADOS_FILTRO.has(estadoUrl) ? estadoUrl : '';
  const carreraUrl = parametrosUrl.get('carreraId') || '';
  const carreraId = esUuidPostgres(carreraUrl) ? carreraUrl : '';
  const periodoUrl = parametrosUrl.get('periodoId') || '';
  // null: el servidor aplica el periodo activo; TODOS: todos los periodos.
  const periodoId = periodoUrl === TODOS_LOS_PERIODOS || esUuidPostgres(periodoUrl) ? periodoUrl : null;
  const [periodoAplicado, establecerPeriodoAplicado] = useState(undefined);
  const paginaUrl = Number(parametrosUrl.get('pagina'));
  const pagina = Number.isSafeInteger(paginaUrl) && paginaUrl > 0 ? paginaUrl : 1;
  const [paginacion, establecerPaginacion] = useState(null);
  const consultaActual = useRef(0);
  const [buscar, establecerBuscar] = useState(buscarUrl);
  const buscarServidor = buscarUrl;
  const rangoUrl = parametrosUrl.get('rango');
  const tipoRango = FILTROS_DE_FECHA.some(({ valor }) => valor === rangoUrl) ? rangoUrl : '';
  const desdeUrl = parametrosUrl.get('desde') || '';
  const hastaUrl = parametrosUrl.get('hasta') || '';
  const rango = tipoRango && FORMATO_FECHA.test(desdeUrl) && FORMATO_FECHA.test(hastaUrl) && desdeUrl <= hastaUrl
    ? { tipo: tipoRango, desde: desdeUrl, hasta: hastaUrl }
    : { tipo: tipoRango, ...rangoRapidoCronograma(tipoRango) };
  const orden = parametrosUrl.get('orden') === 'DESC' ? 'DESC' : 'ASC';
  const parametrosListado = useRef(parametrosUrl);
  useLayoutEffect(() => {
    parametrosListado.current = parametrosUrl;
  }, [parametrosUrl]);
  const cambiarParametrosListado = useCallback((valores) => {
    const nuevos = new URLSearchParams(parametrosListado.current);
    for (const [clave, valor] of Object.entries(valores)) {
      if (valor) nuevos.set(clave, valor);
      else nuevos.delete(clave);
    }
    parametrosListado.current = nuevos;
    establecerParametrosUrl(nuevos, { replace: true });
  }, [establecerParametrosUrl]);
  const [elementos, establecerElementos] = useState([]);
  const [catalogos, establecerCatalogos] = useState(FILTROS_VACIOS);
  const [capacidad, establecerCapacidad] = useState(null);
  const [cargando, establecerCargando] = useState(true);
  const [errorCarga, establecerErrorCarga] = useState(null);
  const [mostrarFormulario, establecerMostrarFormulario] = useState(Boolean(trabajoIdUrl || nuevaUrl));
  const [mostrarPropuesta, establecerMostrarPropuesta] = useState(false);
  const [trabajosDisponibles, establecerTrabajosDisponibles] = useState([]);
  const [buscarTrabajo, establecerBuscarTrabajo] = useState('');
  const [cargandoTrabajos, establecerCargandoTrabajos] = useState(false);
  const [errorTrabajos, establecerErrorTrabajos] = useState('');
  const [idTrabajo, establecerIdTrabajo] = useState(trabajoIdUrl);
  const [idEdicion, establecerIdEdicion] = useState(null);
  const [formulario, establecerFormulario] = useState(nuevoFormulario);
  const formularioInicial = useRef({ valores: formulario, idTrabajo: trabajoIdUrl });
  const [requisitos, establecerRequisitos] = useState(REQUISITOS_INICIALES);
  // RN-28: estudiantes de la sesión nueva; por defecto, todos los que aún no tienen programación.
  const [participantes, establecerParticipantes] = useState([]);
  const [guardando, establecerGuardando] = useState(false);
  const [disponibilidadSala, establecerDisponibilidadSala] = useState(null);
  const [actualizandoEstadoId, establecerActualizandoEstadoId] = useState(null);
  const [impresion, establecerImpresion] = useState(null);
  const buscadorTrabajoRef = useRef(null);
  const cambiarTrabajoRef = useRef(null);

  const periodoEfectivo = periodoEfectivoCronograma(periodoId, periodoAplicado);
  const { desde, hasta } = rango;
  const filtros = useMemo(() => ({
    carreraId, periodoId: periodoEfectivo, estado, buscar: buscarServidor, desde, hasta, orden,
  }), [carreraId, periodoEfectivo, estado, buscarServidor, desde, hasta, orden]);
  const filtrosCandidatos = useMemo(() => {
    if (trabajoIdUrl) {
      return {};
    }
    return { carreraId, periodoId: periodoEfectivo };
  }, [trabajoIdUrl, carreraId, periodoEfectivo]);
  const trabajoSeleccionado = trabajosDisponibles.find((trabajo) => trabajo.idTrabajo === idTrabajo);
  const idElegido = trabajoSeleccionado?.idTrabajo;
  const candidatosEncontrados = useMemo(() => {
    const termino = textoBusquedaTrabajo(buscarTrabajo);
    return trabajosDisponibles.filter((candidato) => textoBusquedaTrabajo([
      candidato.trabajo.codigo, candidato.trabajo.titulo, candidato.carrera.nombre, ...candidato.estudiantes.map(nombre),
    ].join(' ')).includes(termino));
  }, [trabajosDisponibles, buscarTrabajo]);
  const programacionEnEdicion = elementos.find((elemento) => elemento.id === idEdicion);
  const horarioProgramacion = (idEdicion ? programacionEnEdicion : trabajoSeleccionado)?.horarioProgramacion
    ?? HORARIO_PROGRAMACION_PREDETERMINADO;
  const puedeEditar = Boolean(capacidad?.puedeAdministrar);
  const { fechaProgramada, horaProgramada, sala, duracionEstimadaMinutos } = formulario;
  const consultaSala = useMemo(() => {
    const duracion = Number(duracionEstimadaMinutos);
    if (!mostrarFormulario || !puedeEditar || (!idElegido && !idEdicion)
      || !fechaProgramada || !horaProgramada || !sala.trim()
      || !Number.isInteger(duracion) || duracion < 1 || duracion > 240) return null;
    return {
      fechaProgramada, horaProgramada, sala: sala.trim(), duracionEstimadaMinutos: duracion,
      idProgramacion: idEdicion, idTrabajo,
    };
  }, [mostrarFormulario, puedeEditar, idTrabajo, idElegido, idEdicion, fechaProgramada, horaProgramada, sala, duracionEstimadaMinutos]);
  const resultadoSala = disponibilidadSala?.consulta === consultaSala ? disponibilidadSala : null;
  const comprobandoSala = Boolean(consultaSala && !resultadoSala);
  const horarioOcupado = resultadoSala?.disponible === false;
  const salaOcupada = horarioOcupado && (!resultadoSala.motivo || resultadoSala.motivo === 'SALA_OCUPADA');
  const pendientesSeleccionado = trabajoSeleccionado?.estudiantesPendientes ?? [];
  const idsPendientesSeleccionado = pendientesSeleccionado.map(({ id }) => id).join(',');
  const tieneCambiosFormulario = idTrabajo !== formularioInicial.current.idTrabajo
    || Object.entries(formularioInicial.current.valores).some(([campo, valor]) => String(formulario[campo]) !== String(valor))
    || Boolean(idsPendientesSeleccionado && participantes.join(',') !== idsPendientesSeleccionado)
    || requisitos.confirmarAdvertencia || Boolean(requisitos.motivoExcepcion);
  const solicitarCierreFormulario = usarConfirmacionCierre(tieneCambiosFormulario, cerrarFormulario);
  const hayFiltros = Boolean(buscar || carreraId || periodoId || estado || rango.tipo || orden !== 'ASC');

  useEffect(() => {
    if (!mostrarFormulario || idEdicion) return;
    (idElegido ? cambiarTrabajoRef.current : buscadorTrabajoRef.current)?.focus({ preventScroll: true });
  }, [mostrarFormulario, idEdicion, idElegido]);

  useEffect(() => {
    if (!consultaSala) return undefined;
    const controlador = new AbortController();
    const { signal } = controlador;
    const temporizador = window.setTimeout(async () => {
      try {
        const resultado = await consultarDisponibilidadSalaApi(consultaSala, { signal });
        if (signal.aborted) return;
        const { disponible, motivo } = resultado;
        if (disponible) {
          establecerDisponibilidadSala({ consulta: consultaSala, disponible });
          return;
        }
        const titulo = TITULOS_IMPEDIMENTO_PROGRAMACION[motivo] ?? 'Horario no disponible';
        const mensaje = resultado.mensaje ?? 'Otra sustentación coincide con ese horario. Cambie la sala, la hora o la duración.';
        establecerDisponibilidadSala({ consulta: consultaSala, disponible, motivo, titulo, mensaje });
        avisarDisponibilidad(titulo, mensaje);
      } catch (error) {
        if (signal.aborted) return;
        establecerDisponibilidadSala({ consulta: consultaSala, error: error.message });
        avisarDisponibilidad('Disponibilidad sin confirmar', error.message);
      }
    }, 300);
    return () => {
      window.clearTimeout(temporizador);
      controlador.abort();
    };
  }, [consultaSala]);

  useEffect(() => {
    establecerParticipantes(idsPendientesSeleccionado ? idsPendientesSeleccionado.split(',') : []);
  }, [idTrabajo, idsPendientesSeleccionado]);

  useEffect(() => {
    establecerRequisitos(REQUISITOS_INICIALES);
  }, [idTrabajo]);

  function alternarParticipante(id) {
    establecerParticipantes((actuales) => (actuales.includes(id)
      ? actuales.filter((actual) => actual !== id)
      : pendientesSeleccionado.map((estudiante) => estudiante.id).filter((pendiente) => pendiente === id || actuales.includes(pendiente))));
  }

  useEffect(() => {
    if (trabajoIdUrl) {
      formularioInicial.current.idTrabajo = trabajoIdUrl;
      establecerIdTrabajo(trabajoIdUrl);
    }
    if (trabajoIdUrl || nuevaUrl) establecerMostrarFormulario(true);
  }, [trabajoIdUrl, nuevaUrl]);

  useEffect(() => establecerBuscar(buscarUrl), [buscarUrl]);

  useEffect(() => {
    if (buscar.trim() === buscarUrl) return undefined;
    const temporizador = window.setTimeout(() => cambiarParametrosListado({ buscar: buscar.trim(), pagina: null }), 250);
    return () => window.clearTimeout(temporizador);
  }, [buscar, buscarUrl, cambiarParametrosListado]);

  async function cargarListado() {
    // Solo se aplica la respuesta de la última consulta, aunque lleguen fuera de orden.
    const numero = ++consultaActual.current;
    establecerCargando(true);
    establecerErrorCarga(null);
    try {
      const [respuesta, capacidades] = await Promise.all([
        listarPaginaProgramacionesApi({
          carreraId, periodoId: periodoId ?? '', estado, buscar: buscarServidor, desde, hasta, orden,
          pagina, limite: CRONOGRAMA_POR_PAGINA,
        }),
        capacidadesProgramacionesApi(),
      ]);
      if (numero !== consultaActual.current) return;
      establecerElementos(respuesta.elementos);
      establecerCatalogos(respuesta.filtros);
      establecerPaginacion(respuesta.paginacion);
      establecerPeriodoAplicado(respuesta.periodoAplicado);
      establecerCapacidad(capacidades);
    } catch (error) {
      if (numero !== consultaActual.current) return;
      establecerErrorCarga(error);
      establecerElementos([]);
      establecerPaginacion(null);
    } finally {
      if (numero === consultaActual.current) establecerCargando(false);
    }
  }

  useEffect(() => {
    void cargarListado();
    // Se vuelve a consultar al cambiar filtros o página para que la API sea la fuente de verdad.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carreraId, periodoId, estado, buscarServidor, desde, hasta, orden, pagina]);

  useEffect(() => {
    if (!mostrarFormulario || !puedeEditar || idEdicion) return undefined;
    const controlador = new AbortController();
    const { signal } = controlador;
    establecerCargandoTrabajos(true);
    establecerErrorTrabajos('');
    establecerTrabajosDisponibles([]);
    listarTrabajosDisponiblesApi(filtrosCandidatos, { signal })
      .then((respuesta) => {
        if (signal.aborted) return;
        establecerTrabajosDisponibles(respuesta.elementos);
      })
      .catch(async (error) => {
        if (signal.aborted) return;
        establecerErrorTrabajos(error.message);
        if (!hayAlertaModal()) await Swal.fire({ icon: 'error', title: 'No se pudieron cargar los trabajos', text: error.message });
      })
      .finally(() => { if (!signal.aborted) establecerCargandoTrabajos(false); });
    return () => controlador.abort();
  }, [mostrarFormulario, puedeEditar, idEdicion, filtrosCandidatos]);

  useEffect(() => {
    const finalizarImpresion = () => establecerImpresion(null);
    window.addEventListener('afterprint', finalizarImpresion);
    return () => window.removeEventListener('afterprint', finalizarImpresion);
  }, []);

  function abrirNuevaProgramacion() {
    const valores = nuevoFormulario();
    formularioInicial.current = { valores, idTrabajo: '' };
    establecerIdEdicion(null);
    establecerIdTrabajo('');
    establecerBuscarTrabajo('');
    establecerFormulario(valores);
    establecerMostrarFormulario(true);
  }

  function abrirEdicion(programacion) {
    establecerIdEdicion(programacion.id);
    establecerIdTrabajo(programacion.idTrabajo);
    const valores = {
      fechaProgramada: programacion.fechaProgramada,
      horaProgramada: programacion.horaProgramada,
      sala: programacion.sala,
      duracionEstimadaMinutos: programacion.duracionEstimadaMinutos,
      motivo: '',
    };
    formularioInicial.current = { valores, idTrabajo: programacion.idTrabajo };
    establecerFormulario(valores);
    establecerMostrarFormulario(true);
  }

  function cerrarFormulario() {
    establecerMostrarFormulario(false);
    establecerIdEdicion(null);
    establecerIdTrabajo('');
    establecerBuscarTrabajo('');
    establecerRequisitos(REQUISITOS_INICIALES);
    const valores = nuevoFormulario();
    formularioInicial.current = { valores, idTrabajo: '' };
    establecerFormulario(valores);
    if (trabajoIdUrl || nuevaUrl) {
      const parametros = new URLSearchParams(parametrosUrl);
      parametros.delete('trabajoId');
      parametros.delete('nueva');
      establecerParametrosUrl(parametros, { replace: true });
    }
  }

  function cambiarRango(tipo) {
    const fechas = rangoRapidoCronograma(tipo);
    cambiarParametrosListado({ rango: tipo, desde: fechas.desde, hasta: fechas.hasta, pagina: null });
  }

  function borrarFiltros() {
    establecerBuscar('');
    cambiarParametrosListado({ buscar: null, carreraId: null, periodoId: null, estado: null, orden: null,
      rango: null, desde: null, hasta: null, pagina: null });
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (!puedeEditar || guardando || comprobandoSala || horarioOcupado) return;
    if (!formulario.fechaProgramada || !formulario.horaProgramada || !formulario.sala.trim() || (!idEdicion && !trabajoSeleccionado)
      || !Number.isInteger(Number(formulario.duracionEstimadaMinutos))
      || Number(formulario.duracionEstimadaMinutos) < 1 || Number(formulario.duracionEstimadaMinutos) > 240) {
      await Swal.fire({ icon: 'warning', title: 'Complete la programación', text: 'Seleccione el trabajo, ingrese fecha, hora y sala, y defina una duración estimada entera entre 1 y 240 minutos.' });
      return;
    }
    if (horarioProgramacion.bloquearFechasPasadas && formulario.fechaProgramada < fechaHoyInstitucional()) {
      await Swal.fire({ icon: 'warning', title: 'Fecha fuera del rango', text: 'No se pueden programar sustentaciones en fechas pasadas.' });
      return;
    }
    const { horaMinima, horaMaxima } = horarioProgramacion;
    if (formulario.horaProgramada < horaMinima || formulario.horaProgramada > horaMaxima) {
      await Swal.fire({ icon: 'warning', title: 'Hora fuera del rango', text: `La hora de inicio debe estar entre ${horaMinima} y ${horaMaxima}.` });
      return;
    }
    if (idEdicion && !formulario.motivo.trim()) {
      await Swal.fire({ icon: 'warning', title: 'Indique el motivo', text: 'Toda reprogramación registra su motivo en el historial del trabajo.' });
      return;
    }
    if (!idEdicion && trabajoSeleccionado && participantes.length === 0) {
      await Swal.fire({ icon: 'warning', title: 'Seleccione los participantes', text: 'La sesión debe incluir al menos un estudiante.' });
      return;
    }
    const { motivo, ...datosSesion } = formulario;
    establecerGuardando(true);
    try {
      if (idEdicion) {
        await actualizarProgramacionApi({ id: idEdicion, ...datosSesion, motivo, duracionEstimadaMinutos: Number(formulario.duracionEstimadaMinutos) });
      } else {
        await crearProgramacionApi({
          idTrabajo,
          ...datosSesion,
          duracionEstimadaMinutos: Number(formulario.duracionEstimadaMinutos),
          confirmarAdvertencia: requisitos.confirmarAdvertencia,
          motivoExcepcion: requisitos.motivoExcepcion || undefined,
          ...(trabajoSeleccionado ? { idEstudiantes: participantes } : {}),
        });
      }
      cerrarFormulario();
      await cargarListado();
      await Swal.fire({
        icon: 'success',
        title: idEdicion ? 'Programación actualizada' : 'Sustentación programada',
        text: 'Los cambios se guardaron correctamente.',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'No se guardó la programación', text: error.details?.join(' ') || error.message });
    } finally {
      establecerGuardando(false);
    }
  }

  // El cronograma es de horario previsto: no se registra el inicio ni el fin real de la defensa.
  // La única acción de estado es cancelar una sesión programada.
  async function cancelarProgramacion(elemento) {
    if (!puedeEditar || actualizandoEstadoId) return;
    const confirmacion = await Swal.fire({
      icon: 'warning',
      title: '¿Cancelar la programación?',
      text: 'La sala quedará disponible para otro horario. No se borrará el registro.',
      showCancelButton: true,
      confirmButtonText: 'Confirmar',
      cancelButtonText: 'Volver',
    });
    if (!confirmacion.isConfirmed) return;

    establecerActualizandoEstadoId(elemento.id);
    try {
      await cambiarEstadoProgramacionApi({ id: elemento.id, estado: 'CANCELADA' });
      await cargarListado();
      await Swal.fire({
        icon: 'success',
        title: 'Programación cancelada',
        text: 'La sala ya puede asignarse a otra sustentación.',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'No se cambió el estado', text: error.message });
    } finally {
      establecerActualizandoEstadoId(null);
    }
  }

  async function imprimir() {
    try {
      const resultado = await obtenerImpresionProgramacionesApi(filtros);
      establecerImpresion({ ...resultado, consulta: filtros });
      window.setTimeout(() => window.print(), 30);
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'No se pudo preparar el cronograma', text: error.message });
    }
  }

  return (
    <div className="cronograma-page">
      <div className="cronograma-screen-only" id="cronograma-inicio" tabIndex={-1}>
        <EncabezadoPagina
          title="Cronograma de sustentaciones"
          actions={(
            <div className="cronograma-header-actions">
              <button className="button button-outline" type="button" onClick={() => void cargarListado()} disabled={cargando}>
                <RefreshCw size={17} aria-hidden="true" /> Actualizar
              </button>
              <button className="button button-outline" type="button" onClick={() => void imprimir()} disabled={cargando || elementos.length === 0}>
                <Printer size={17} aria-hidden="true" /> Imprimir / guardar PDF
              </button>
              {puedeEditar && <>
                <button className="button button-outline" type="button" onClick={() => establecerMostrarPropuesta(true)}>
                  <CalendarDays size={17} aria-hidden="true" /> Programación masiva
                </button>
                <button className="button button-primary" type="button" onClick={abrirNuevaProgramacion}>
                  <FilePlus2 size={17} aria-hidden="true" /> Nueva programación
                </button>
              </>}
            </div>
          )}
        />
        <BotonSubirPagina visible={mostrarSubir} desplazarHasta={desplazarHasta}
          idInicio="cronograma-inicio" etiqueta="Volver arriba del cronograma" />

        {capacidad && !capacidad.puedeAdministrar && (
          <AlertaInstitucional tono="warning" titulo="Edición no disponible">
            Su perfil puede consultar el cronograma, pero no crear ni modificar programaciones.
          </AlertaInstitucional>
        )}

        {errorCarga && (
          <AlertaInstitucional tono="danger" titulo="No fue posible cargar las programaciones">
            <p>{errorCarga.message}</p>
            <button className="button button-outline" type="button" onClick={() => void cargarListado()}>Reintentar</button>
          </AlertaInstitucional>
        )}

        {mostrarPropuesta && puedeEditar && (
          <ModalProgramacionMasiva catalogos={catalogos} carreraId={carreraId} periodoId={periodoEfectivoCronograma(periodoId, periodoAplicado)}
            alCerrar={() => establecerMostrarPropuesta(false)} alGuardar={cargarListado} />
        )}

        <ModalFormularioCatalogo
          abierto={mostrarFormulario && puedeEditar}
          className="cronograma-modal"
          etiquetaSeccion={null}
          titulo={idEdicion ? 'Editar sustentación' : 'Agregar una sustentación'}
          alCerrar={solicitarCierreFormulario}
          alEnviar={guardar}
          alInvalidar={avisarCampoInvalido}
          guardando={guardando}
          deshabilitarGuardar={comprobandoSala || horarioOcupado || (!idEdicion && !trabajoSeleccionado)}
          textoGuardar="Guardar programación"
        >
          {idEdicion ? (
            <div className="cronograma-selected-work">
              <strong>{referenciaTrabajo(programacionEnEdicion?.trabajo)}</strong>
              <span>{programacionEnEdicion?.carrera.nombre} · período {programacionEnEdicion?.periodo.codigo}</span>
            </div>
          ) : trabajoSeleccionado ? (
            <div className="cronograma-selected-work">
              <strong>{referenciaTrabajo(trabajoSeleccionado.trabajo)}</strong>
              <button ref={cambiarTrabajoRef} className="button button-outline" type="button" onClick={() => establecerIdTrabajo('')}>Cambiar trabajo</button>
            </div>
          ) : (
            <SelectorTrabajoCronograma campo={buscadorTrabajoRef} texto={buscarTrabajo} alEscribir={establecerBuscarTrabajo}
              alElegir={establecerIdTrabajo} candidatos={candidatosEncontrados} total={trabajosDisponibles.length}
              cargando={cargandoTrabajos} error={errorTrabajos} />
          )}

          {!idEdicion && trabajoSeleccionado?.politicaProgramacion && (
            <div key={idTrabajo}>
              {trabajoSeleccionado.politicaProgramacion.advertencias.length > 0 && (
                <label className="cronograma-participante"><input type="checkbox" name="confirmarAdvertencia" required
                  checked={requisitos.confirmarAdvertencia} onChange={(e) => establecerRequisitos({ ...requisitos, confirmarAdvertencia: e.target.checked })} /> Confirmo que deseo programar con estos requisitos pendientes: {trabajoSeleccionado.politicaProgramacion.advertencias.join(', ')}</label>
              )}
              {trabajoSeleccionado.politicaProgramacion.excepciones.length > 0 && (
                <label className="field">Motivo de excepción para {trabajoSeleccionado.politicaProgramacion.excepciones.join(', ')}
                  <textarea name="motivoExcepcion" required maxLength={1000} className="input" value={requisitos.motivoExcepcion}
                    onChange={(e) => establecerRequisitos({ ...requisitos, motivoExcepcion: e.target.value })} />
                </label>
              )}
            </div>
          )}
          {trabajoSeleccionado && (
            <div className="cronograma-context-grid">
              <div><strong>Estudiante(s)</strong><span>{personaLista(trabajoSeleccionado.estudiantes)}</span></div>
              <div><strong>Tribunal confirmado</strong><span>{personaLista(trabajoSeleccionado.tribunal)}</span></div>
              <div><strong>Carrera y período</strong><span>{trabajoSeleccionado.carrera.nombre} · {trabajoSeleccionado.periodo.codigo}</span></div>
            </div>
          )}

          {!idEdicion && trabajoSeleccionado && (
            <fieldset className="field cronograma-participantes">
              <legend>Participantes de esta sesión</legend>
              {pendientesSeleccionado.map((estudiante) => (
                <label key={estudiante.id} className="cronograma-participante">
                  <input
                    type="checkbox"
                    checked={participantes.includes(estudiante.id)}
                    onChange={() => alternarParticipante(estudiante.id)}
                    disabled={pendientesSeleccionado.length === 1}
                  />
                  <span>{nombre(estudiante)}</span>
                </label>
              ))}
              <small>
                {pendientesSeleccionado.length < trabajoSeleccionado.estudiantes.length
                  ? 'El otro estudiante del trabajo ya tiene su propia programación.'
                  : pendientesSeleccionado.length > 1
                    ? 'Desmarque a un estudiante para que sustente en otra sesión; podrá programarlo después.'
                    : 'Sesión individual.'}
              </small>
            </fieldset>
          )}

          <div className="cronograma-form-fields">
            <div className="field">
              <label htmlFor="cronograma-fecha"><CalendarDays size={16} /> Fecha</label>
              <input id="cronograma-fecha" className="input" type="date"
                data-enfoque-inicial={idEdicion ? '' : undefined}
                min={horarioProgramacion.bloquearFechasPasadas ? fechaHoyInstitucional() : undefined}
                aria-describedby={horarioProgramacion.bloquearFechasPasadas ? 'cronograma-fecha-ayuda' : undefined}
                value={formulario.fechaProgramada} onChange={(evento) => establecerFormulario((actual) => ({ ...actual, fechaProgramada: evento.target.value }))} required />
              {horarioProgramacion.bloquearFechasPasadas && <small id="cronograma-fecha-ayuda">Desde hoy, hora de Ecuador continental.</small>}
            </div>
            <div className="field">
              <label htmlFor="cronograma-hora"><Clock3 size={16} /> Hora</label>
              <input id="cronograma-hora" className="input" type="time"
                min={horarioProgramacion.horaMinima} max={horarioProgramacion.horaMaxima}
                aria-describedby="cronograma-hora-ayuda"
                value={formulario.horaProgramada} onChange={(evento) => establecerFormulario((actual) => ({ ...actual, horaProgramada: evento.target.value }))} required />
              <small id="cronograma-hora-ayuda">Inicio entre {horarioProgramacion.horaMinima} y {horarioProgramacion.horaMaxima}.</small>
            </div>
            <div className="field">
              <label htmlFor="cronograma-sala"><MapPin size={16} /> Sala</label>
              <input id="cronograma-sala" className="input" maxLength={160} value={formulario.sala}
                aria-invalid={salaOcupada} aria-describedby="cronograma-disponibilidad-sala"
                onChange={(evento) => establecerFormulario((actual) => ({ ...actual, sala: evento.target.value }))} placeholder="Ej. Sala 2" required />
            </div>
            <div className="field">
              <label htmlFor="cronograma-duracion"><Clock3 size={16} /> Duración (min)</label>
              <input id="cronograma-duracion" className="input" type="number" min="1" max="240" step="1" value={formulario.duracionEstimadaMinutos} onChange={(evento) => establecerFormulario((actual) => ({ ...actual, duracionEstimadaMinutos: evento.target.value }))} required />
              <small>De 1 a 240 minutos.</small>
            </div>
          </div>
          {idEdicion && (
            <div className="field">
              <label htmlFor="cronograma-motivo">Motivo de la reprogramación</label>
              <textarea
                id="cronograma-motivo"
                className="input"
                rows={2}
                maxLength={500}
                value={formulario.motivo}
                onChange={(evento) => establecerFormulario((actual) => ({ ...actual, motivo: evento.target.value }))}
                required
              />
              <small>Queda en el historial del trabajo junto con la fecha, hora y sala anteriores.</small>
            </div>
          )}
          <div id="cronograma-disponibilidad-sala" role="status" hidden={!consultaSala}>
            {comprobandoSala && <small>Comprobando disponibilidad de la sala…</small>}
            {horarioOcupado && <AlertaInstitucional tono="warning" titulo={resultadoSala.titulo}>
              {resultadoSala.mensaje}
            </AlertaInstitucional>}
            {resultadoSala?.disponible === true && <small>Sala disponible para el horario indicado.</small>}
            {resultadoSala?.error && <AlertaInstitucional tono="warning" titulo="Disponibilidad sin confirmar">
              {resultadoSala.error}
            </AlertaInstitucional>}
          </div>
          <p className="cronograma-conflict-note">Se permiten horarios consecutivos. Si se solapan, cada sustentación necesita su propia sala y debe haber cupo simultáneo.</p>
        </ModalFormularioCatalogo>

        <section className="card cronograma-list-card" aria-labelledby="cronograma-list-title">
          <header className="cronograma-list-header">
            <div><span className="section-kicker">Agenda institucional</span><h2 id="cronograma-list-title">Sustentaciones programadas</h2></div>
            <span className="cronograma-count" aria-live="polite">{cargando ? 'Cargando…' : `${paginacion?.total ?? elementos.length} registros`}</span>
          </header>

          <div className="cronograma-filters">
            <label className="field cronograma-search" htmlFor="cronograma-buscar">
              <span>Buscar trabajo, estudiante, tribunal o sala</span>
              <span className="cronograma-search-input"><Search size={17} aria-hidden="true" /><input id="cronograma-buscar" className="input" value={buscar} onChange={(evento) => establecerBuscar(evento.target.value)} /></span>
            </label>
            <label className="field" htmlFor="cronograma-carrera"><span>Carrera</span>
              <select id="cronograma-carrera" className="input" value={carreraId} onChange={(evento) => cambiarParametrosListado({ carreraId: evento.target.value, pagina: null })}>
                <option value="">Todas las carreras</option>
                {catalogos.carreras.map((carrera) => <option key={carrera.id} value={carrera.id}>{carrera.nombre}</option>)}
              </select>
            </label>
            <label className="field" htmlFor="cronograma-periodo"><span>Período</span>
              <select id="cronograma-periodo" className="input" value={periodoId ?? (periodoAplicado || TODOS_LOS_PERIODOS)} onChange={(evento) => cambiarParametrosListado({ periodoId: evento.target.value, pagina: null })}>
                <option value={TODOS_LOS_PERIODOS}>Todos los períodos</option>
                {catalogos.periodos.map((periodo) => <option key={periodo.id} value={periodo.id}>{periodo.activo ? `${periodo.codigo} (actual)` : periodo.codigo}</option>)}
              </select>
            </label>
            <label className="field" htmlFor="cronograma-estado"><span>Estado</span>
              <select id="cronograma-estado" className="input" value={estado} onChange={(evento) => cambiarParametrosListado({ estado: evento.target.value, pagina: null })}>
                <option value="">Todos los estados</option>
                <option value="PROXIMA">Programadas</option>
                <option value="EN_CURSO_O_PENDIENTE">En curso o pendientes</option>
                <option value="CANCELADA">Canceladas</option>
              </select>
            </label>
          </div>

          <div className="cronograma-filter-actions">
            <div className="cronograma-date-filters" role="group" aria-label="Rango de fechas">
              {FILTROS_DE_FECHA.map(({ valor, etiqueta }) => (
                <button key={valor} className="button button-outline" type="button" aria-pressed={rango.tipo === valor}
                  onClick={() => cambiarRango(valor)}>{etiqueta}</button>
              ))}
            </div>
            <label className="cronograma-order" htmlFor="cronograma-orden">
              Orden por fecha y hora
              <select id="cronograma-orden" className="input" value={orden} onChange={(evento) => cambiarParametrosListado({ orden: evento.target.value === 'DESC' ? 'DESC' : null, pagina: null })}>
                <option value="ASC">Ascendente</option>
                <option value="DESC">Descendente</option>
              </select>
            </label>
            {hayFiltros && <button className="button button-outline" type="button" onClick={borrarFiltros}>Borrar filtros</button>}
          </div>

          {cargando && elementos.length === 0 ? <p className="cronograma-loading" role="status">Cargando cronograma…</p> : null}
          {!cargando && !errorCarga && elementos.length === 0 ? (
            <div className="cronograma-empty"><CalendarDays size={30} aria-hidden="true" /><h3>No hay sustentaciones para estos filtros</h3><p>Pruebe otro período, carrera o estado, o agregue un trabajo elegible.</p></div>
          ) : null}
          {elementos.length > 0 ? (
            <div className="cronograma-table-wrap">
              <table className="cronograma-table" role="table">
                <caption className="sr-only">Sustentaciones programadas y acciones disponibles</caption>
                <thead role="rowgroup"><tr role="row"><th scope="col">Fecha</th><th scope="col">Horario estimado</th><th scope="col">Estudiante(s)</th><th scope="col">Trabajo</th><th scope="col">Tribunal</th><th scope="col">Sala</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
                <tbody role="rowgroup">
                  {elementos.map((elemento) => (
                    <tr key={elemento.id} role="row">
                      <td role="cell" data-label="Fecha">{mostrarFecha(elemento.fechaProgramada)}</td>
                      <td role="cell" data-label="Horario estimado"><strong>{rangoEstimado(elemento.fechaProgramada, elemento.horaProgramada, elemento.duracionEstimadaMinutos)}</strong><small>{elemento.duracionEstimadaMinutos} min estimados</small></td>
                      <td role="cell" data-label="Estudiante(s)">{personaLista(elemento.estudiantes)}</td>
                      <td role="cell" data-label="Trabajo"><EnlaceConsulta className="cronograma-work-link" to={`/trabajos/${elemento.idTrabajo}`} vistaIndependiente>{referenciaTrabajo(elemento.trabajo)}</EnlaceConsulta><small>{elemento.carrera.nombre} · {elemento.periodo.codigo}</small></td>
                      <td role="cell" data-label="Tribunal">{elemento.tribunal.length ? elemento.tribunal.map((miembro) => <span className="cronograma-persona" key={miembro.id}><UsersRound size={14} /> {miembro.posicion}. {nombre(miembro)}</span>) : 'Sin tribunal confirmado'}</td>
                      <td role="cell" data-label="Sala">{elemento.sala}</td>
                      <td role="cell" data-label="Estado">
                        <span className={`cronograma-status cronograma-status-${(elemento.estadoCronograma ?? elemento.estado).toLowerCase()}`}>
                          {etiquetaEstado(elemento.estadoCronograma ?? elemento.estado)}
                        </span>
                      </td>
                      <td role="cell" data-label="Acciones"><div className="cronograma-row-actions">
                        {elemento.estado === 'PROGRAMADA' && puedeEditar && <>
                          <button className="button button-outline cronograma-action-button" type="button" aria-label="Editar programación" title="Editar programación" onClick={() => abrirEdicion(elemento)}><Pencil size={17} aria-hidden="true" /></button>
                          <button className="button button-outline cronograma-action-button" type="button" aria-label="Cancelar programación" title="Cancelar programación" disabled={actualizandoEstadoId === elemento.id} onClick={() => void cancelarProgramacion(elemento)}><Ban size={17} aria-hidden="true" /></button>
                        </>}
                        {(!puedeEditar || elemento.estado !== 'PROGRAMADA') && <span className="cronograma-readonly">Solo consulta</span>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {!errorCarga && <Paginador paginacion={paginacion} alCambiar={(nuevaPagina) => cambiarParametrosListado({ pagina: nuevaPagina > 1 ? nuevaPagina : null })}
            deshabilitado={cargando} etiqueta="Páginas del cronograma" />}
        </section>
      </div>

      {impresion && (
        <section className="cronograma-print" aria-label="Documento para impresión">
          <header className="cronograma-print-header">
            <p>GESTIÓN DE TITULACIÓN</p>
            <h1>CRONOGRAMA DE SUSTENTACIONES</h1>
            <p>Facultad de Ciencias de la Vida y Tecnologías</p>
            <p>Carrera: {nombreCarrera(impresion.filtros, impresion.consulta.carreraId)} · Período: {codigoPeriodo(impresion.filtros, impresion.consulta.periodoId)}</p>
            <p>Estado: {etiquetaEstado(impresion.consulta.estado) || 'Todos los estados'}{impresion.consulta.buscar && ` · Búsqueda: ${impresion.consulta.buscar}`}</p>
            <p>Fechas: {impresion.consulta.desde ? `${mostrarFecha(impresion.consulta.desde)} – ${mostrarFecha(impresion.consulta.hasta)}` : 'Todas'} · Orden: {impresion.consulta.orden === 'DESC' ? 'Descendente' : 'Ascendente'}</p>
            <p>Generado: {new Date(impresion.generadoEn).toLocaleString('es-EC')}</p>
          </header>
          <table className="cronograma-print-table">
            <thead><tr><th>Fecha</th><th>Horario estimado</th><th>Estado</th><th>Estudiantes</th><th>Tema del trabajo</th><th>Tribunal</th><th>Sala</th></tr></thead>
            <tbody>{impresion.elementos.map((elemento) => (
              <tr key={elemento.id}>
                <td>{mostrarFecha(elemento.fechaProgramada)}</td><td>{rangoEstimado(elemento.fechaProgramada, elemento.horaProgramada, elemento.duracionEstimadaMinutos)}<br /><small>{elemento.duracionEstimadaMinutos} min estimados</small></td>
                <td>{etiquetaEstado(elemento.estadoCronograma ?? elemento.estado)}</td>
                <td>{personaLista(elemento.estudiantes)}</td>
                <td>{elemento.trabajo.titulo}<br /><small>{[codigoVisibleTrabajo(elemento.trabajo.codigo), elemento.carrera.nombre, `período ${elemento.periodo.codigo}`].filter(Boolean).join(' · ')}</small></td>
                <td>{elemento.tribunal.map((miembro) => `${miembro.posicion}. ${nombre(miembro)}`).join('; ')}</td>
                <td>{elemento.sala}</td>
              </tr>
            ))}</tbody>
          </table>
          {impresion.elementos.length === 0 && <p>No hay sustentaciones para imprimir con los filtros seleccionados.</p>}
        </section>
      )}
    </div>
  );
}
