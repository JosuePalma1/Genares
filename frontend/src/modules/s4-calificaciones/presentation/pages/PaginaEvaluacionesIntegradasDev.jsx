import { BotonSubirPagina, usarDesplazamientoPagina } from '../components/DesplazamientoPagina';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CloudUpload, FilePen, RefreshCw, ShieldAlert, UserRound } from 'lucide-react';
import { AlertaInstitucional, BotonVolver, EncabezadoPagina, EstadoVacio } from '../components/interfaz';
import { FormularioRubricaComparativa } from '../components/FormularioRubricaComparativa';
import { FormularioRubrica } from '../components/FormularioRubrica';
import { DialogoGenares } from '../components/dialogos';
import { ResumenCierreEvaluacion } from '../components/ResumenCierreEvaluacion';
import { usarAdvertenciaCambiosSinGuardar } from '../../domain/cambiosSinGuardar';
import { origenConsultaValido } from '../../domain/navegacionRetorno';
import { adaptarEtapaRubricaMer, obtenerCalificacionesEditables, obtenerObservacionesEditables } from '../../domain/adaptacionRubricaMer';
import { cerrarEvaluacionOralMerDev, construirPuntajesOrales, guardarBorradorOralMerDev,
  obtenerEvaluacionesMerDev, validarPuntajesOrales } from '../services/evaluacionesMerDev';
import { claveBorrador, leerBorrador, guardarBorrador, eliminarBorrador, leerExpediente,
  guardarExpediente, etiquetaSincronizacion, ESTADO_LOCAL, sincronizarBorrador,
  RESULTADO_SINCRONIZACION, estadoAlConsultarExpediente, marcarEnEdicion } from '../../domain/borradoresLocales';
import { usarConexion, esErrorDeConexion } from '../hooks/usarConexion';
import { sumarCalificaciones, maximoEtapa } from '../../domain/flujoTrabajo';
import { usarRespaldoBorradores } from '../hooks/usarRespaldoBorradores';
import { usarCapacidadesCorrecciones } from '../hooks/usarCapacidadesCorrecciones';
import './evaluacionesMerDev.css';

function armarNotas(indicadores, evaluacion) {
  const porId = new Map((evaluacion?.puntajes ?? []).map((p) => [p.idIndicador, p]));
  return Object.fromEntries(indicadores.map((ind) => {
    const valor = porId.get(ind.id);
    return [ind.id, { score: valor?.score == null ? '' : String(valor.score), observation: valor?.observation ?? '' }];
  }));
}

/** RNF-09: en la APK, los borradores duraderos se restauran antes de abrir la evaluación. */
export default function PaginaEvaluacionesIntegradasDev(props) {
  const respaldoListo = usarRespaldoBorradores();
  const [seleccion] = useSearchParams();
  const { asignacionId, idEstudiante } = useParams();
  const etapaInicial = seleccion.get('etapa') ?? '';
  const evaluadorInicial = seleccion.get('evaluador') ?? '';
  if (!respaldoListo) return <p className="card" role="status">Recuperando los borradores guardados en este dispositivo…</p>;
  return <EvaluacionIntegrada key={JSON.stringify([asignacionId, idEstudiante, props.tipo, etapaInicial, evaluadorInicial])}
    {...props} etapaInicial={etapaInicial} evaluadorInicial={evaluadorInicial} />;
}

function usarEvaluacionIndividual({ activo = true, soloConsulta, asignacionId, tipo, etapa, indicadores, rubricaFormulario, datos, evaluador, evaluadorId, etapaId, idEstudiante, estudiante, estado, setRecarga, sinConexion, redDisponible, registrarResultado }) {
  const [notas, setNotas] = useState({});
  const [revision, setRevision] = useState(0);
  const [cambiado, setCambiado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(null);
  const [avisoRespaldo, setAvisoRespaldo] = useState('');
  const [estadoLocal, setEstadoLocal] = useState(null);
  const [guardadoServidor, setGuardadoServidor] = useState(false);
  const [contextoCargado, setContextoCargado] = useState(null);
  const [cierreConfirmado, setCierreConfirmado] = useState(null);
  const operacion = useRef(false);
  const revisionBaseLocal = useRef(0);
  const calificaciones = useMemo(() => obtenerCalificacionesEditables(notas), [notas]);
  const observaciones = useMemo(() => obtenerObservacionesEditables(notas), [notas]);
  const idTitular = tipo === 'ORAL' ? estudiante?.id : null;
  const etiqueta = tipo === 'ORAL' ? 'oral' : 'escrita';
  const evaluacionServidor = datos?.evaluaciones.find((e) => e.idEtapaRubrica === etapa?.id
    && e.idAsignacionTribunal === evaluador?.id && e.idEstudiante === idTitular);
  const claveRespaldo = !activo ? null : claveBorrador({
    asignacionId, tipo, idEtapa: etapa?.id, idTitular, idEvaluador: evaluador?.id,
  });
  const evaluacion = cierreConfirmado?.clave === claveRespaldo && evaluacionServidor?.estado !== 'CERRADA'
    ? cierreConfirmado.evaluacion : evaluacionServidor;
  // RF-31: esta página sincroniza su propio borrador; la sincronización global lo omite mientras está abierta.
  useEffect(() => marcarEnEdicion(claveRespaldo), [claveRespaldo]);
  const cerrado = evaluacion && evaluacion.estado !== 'BORRADOR';
  const seleccionNoDisponible = Boolean(datos && (
    (evaluadorId && evaluador?.id !== evaluadorId)
    || (etapaId && etapa?.id !== etapaId)
    || (idEstudiante && !datos.estudiantes.some(({ id }) => id === idEstudiante))
  ));
  const bloqueadoSinSesion = etapa?.kind === 'ORAL' && !!estudiante && !datos?.oralSinSesion
    && !datos?.estudiantesConSesion?.includes(estudiante.id);
  const editable = !soloConsulta && !bloqueadoSinSesion && !!datos?.puedeGuardarBorradores && !cerrado && !!claveRespaldo && !seleccionNoDisponible;
  const completo = indicadores.length > 0 && indicadores.every(({ id }) => {
    const valor = notas[id]?.score;
    return valor != null && String(valor).trim() !== '';
  });

  useEffect(() => {
    if (!claveRespaldo || (cambiado && contextoCargado === claveRespaldo)) return;
    const revisionServidor = Number(evaluacion?.revision ?? 0);
    const respaldo = leerBorrador(claveRespaldo);
    revisionBaseLocal.current = respaldo?.revisionBase ?? revisionServidor;
    setNotas(respaldo?.notas ?? armarNotas(indicadores, evaluacion));
    setRevision(revisionServidor);
    setGuardadoServidor(!estado.desdeCopia && Boolean(evaluacion) && !respaldo);
    setEstadoLocal(respaldo && cerrado ? ESTADO_LOCAL.CONFLICTO : respaldo?.estado ?? null);
    setCambiado(false);
    setAvisoRespaldo('');
    setContextoCargado(claveRespaldo);
  }, [claveRespaldo, evaluacion, indicadores, estado.desdeCopia, cerrado]);

  function descartarCambios() {
    eliminarBorrador(claveRespaldo);
    setNotas(armarNotas(indicadores, evaluacion));
    setEstadoLocal(null);
    setCambiado(false);
    setAvisoRespaldo('');
  }

  usarAdvertenciaCambiosSinGuardar(cambiado, descartarCambios);

  function confirmarCambio() {
    return !operacion.current && (!cambiado || window.confirm('Los cambios no se pudieron guardar localmente. ¿Salir del formulario?'));
  }

  function cambiarNota(id, campo, valor) {
    if (operacion.current || contextoCargado !== claveRespaldo || estadoLocal === ESTADO_LOCAL.CONFLICTO) return;
    if (campo === 'score' && valor !== '') {
      const maximo = Number(indicadores.find((i) => i.id === id)?.calificacionMaxima);
      if (!/^\d*(?:\.\d{0,4})?$/.test(String(valor)) || Number(valor) > maximo) {
        setAviso({ tipo: 'error', texto: `Ingresa una nota entre 0 y ${maximo}, con hasta cuatro decimales.` });
        return;
      }
    }
    const siguientes = { ...notas, [id]: { ...notas[id], [campo]: valor } };
    setNotas(siguientes);
    const revisionBase = revisionBaseLocal.current;
    const nuevoEstado = sinConexion ? ESTADO_LOCAL.PENDIENTE : ESTADO_LOCAL.LOCAL;
    const respaldado = guardarBorrador(claveRespaldo, {
      revisionBase, notas: siguientes, estado: nuevoEstado, idOperacion: globalThis.crypto?.randomUUID?.(),
    });
    setEstadoLocal(respaldado ? nuevoEstado : null);
    setGuardadoServidor(false);
    setAvisoRespaldo(respaldado ? '' : 'No se pudieron guardar los cambios en este dispositivo.');
    setCambiado(!respaldado);
    setAviso(null);
  }

  const guardarRef = useRef(null);
  useEffect(() => {
    if (!editable || contextoCargado !== claveRespaldo || !redDisponible
      || ![ESTADO_LOCAL.LOCAL, ESTADO_LOCAL.PENDIENTE].includes(estadoLocal)) return undefined;
    const inicial = setTimeout(() => void guardarRef.current(), 900);
    const reintento = setInterval(() => void guardarRef.current(), 12000);
    return () => { clearTimeout(inicial); clearInterval(reintento); };
  }, [editable, contextoCargado, claveRespaldo, redDisponible, estadoLocal, notas]);

  async function consultarEvaluacionActual() {
    const actual = await obtenerEvaluacionesMerDev(asignacionId);
    return actual.evaluaciones.find((item) => item.idEtapaRubrica === etapa.id
      && item.idAsignacionTribunal === evaluador.id && item.idEstudiante === idTitular);
  }

  async function recuperarEdicion() {
    if (operacion.current || sinConexion || estadoLocal !== ESTADO_LOCAL.CONFLICTO) return;
    operacion.current = true;
    try {
      const remota = await consultarEvaluacionActual();
      const puedeConservarLocal = editable && (!remota || remota.estado === 'BORRADOR');
      const notasServidor = armarNotas(indicadores, remota);
      const comparacion = document.createElement('div');
      comparacion.className = 'em-conflicto-comparacion';
      const instrucciones = document.createElement('p');
      instrucciones.textContent = puedeConservarLocal
        ? 'Conservar mi borrador guarda tus valores locales en el servidor si la revisión sigue vigente. Usar el servidor elimina tu copia local y carga los valores del servidor. Cancelar conserva las dos copias.'
        : 'La copia del servidor no se puede reemplazar. Usar el servidor elimina tu copia local y carga los valores guardados. Cancelar conserva las dos copias.';
      comparacion.append(instrucciones);
      const tabla = document.createElement('table');
      const cabecera = tabla.createTHead().insertRow();
      for (const titulo of ['Indicador', 'Tu copia local', `Servidor · revisión ${remota?.revision ?? 0}`]) {
        const celda = document.createElement('th');
        celda.scope = 'col';
        celda.textContent = titulo;
        cabecera.append(celda);
      }
      const cuerpo = tabla.createTBody();
      indicadores.forEach((indicador, indice) => {
        const local = notas[indicador.id] ?? {};
        const servidor = notasServidor[indicador.id];
        if (String(local.score ?? '') === servidor.score && (local.observation ?? '') === servidor.observation) return;
        const fila = cuerpo.insertRow();
        const etiqueta = document.createElement('th');
        etiqueta.scope = 'row';
        etiqueta.textContent = indicador.label || `Indicador ${indice + 1}`;
        fila.append(etiqueta);
        for (const copia of [local, servidor]) {
          fila.insertCell().textContent = `${String(copia.score ?? '') || 'Sin nota'}\n${copia.observation || 'Sin observación'}`;
        }
      });
      if (cuerpo.rows.length) comparacion.append(tabla);
      else {
        const mensaje = document.createElement('p');
        mensaje.textContent = 'Las dos copias muestran las mismas notas y observaciones.';
        comparacion.append(mensaje);
      }
      const respuesta = await DialogoGenares.fire({
        icon: 'warning', title: 'Conflicto entre borradores', html: comparacion, width: 'min(52rem, 96vw)',
        showConfirmButton: puedeConservarLocal, showDenyButton: true, showCancelButton: true, focusCancel: true,
        confirmButtonText: 'Conservar mi borrador', denyButtonText: 'Usar el servidor', cancelButtonText: 'Cancelar',
      });
      if (respuesta.isDenied) {
        descartarCambios();
        setRecarga((actual) => actual + 1);
        return;
      }
      if (!respuesta.isConfirmed) return;
      const revisionBase = Number(remota?.revision ?? 0);
      if (!guardarBorrador(claveRespaldo, { revisionBase, notas, estado: ESTADO_LOCAL.LOCAL, idOperacion: globalThis.crypto?.randomUUID?.() })) {
        setAviso({ tipo: 'error', texto: 'No se pudo actualizar la copia local. La evaluación sigue protegida.' });
        return;
      }
      revisionBaseLocal.current = revisionBase;
      setRevision(revisionBase);
      setEstadoLocal(ESTADO_LOCAL.LOCAL);
      setAviso(null);
    } catch {
      setAviso({ tipo: 'error', texto: 'No se pudo consultar la revisión del servidor. Tu borrador local se conserva.' });
    } finally {
      operacion.current = false;
    }
  }

  async function guardar(cerrar = false, confirmado = false) {
    if (!editable || operacion.current || contextoCargado !== claveRespaldo
      || estadoLocal === ESTADO_LOCAL.CONFLICTO || !indicadores.length
      || (cerrar && (sinConexion || estado.desdeCopia))) return;
    const registro = leerBorrador(claveRespaldo);
    if (!cerrar && (!redDisponible || (!registro && !cambiado))) return;
    const revisionBase = revisionBaseLocal.current;
    operacion.current = true;
    const puntajes = construirPuntajesOrales(indicadores, notas);
    try {
      validarPuntajesOrales(indicadores, puntajes);
      if (cerrar) {
        if (!datos.puedeCerrarEvaluaciones || !completo) return;
        const respuesta = confirmado ? { isConfirmed: true } : await DialogoGenares.fire({
          icon: 'warning',
          title: tipo === 'ORAL' ? '¿Terminar de calificar?' : '¿Confirmar nota?',
          text: `${tipo === 'ORAL' ? estudiante.nombre : datos.tema} · ${etapa.nombre} · ${evaluador.nombre}. Revisa el total antes de cerrar: ${sumarCalificaciones(calificaciones, indicadores).toFixed(2)} / ${maximoEtapa(rubricaFormulario, etapa.id).toFixed(2)}. El formulario quedará en solo lectura.`,
          showCancelButton: true,
          confirmButtonText: tipo === 'ORAL' ? 'Terminar de calificar' : 'Confirmar nota',
          cancelButtonText: 'Seguir editando',
        });
        if (!respuesta.isConfirmed) return;
      }
      setGuardando(true);
      setAviso(null);
      const enviar = cerrar ? cerrarEvaluacionOralMerDev : guardarBorradorOralMerDev;
      const enviarPuntajes = () => enviar(asignacionId, {
        idEtapaRubrica: etapa.id, idAsignacionTribunal: evaluador.id, idEstudiante: idTitular,
        revisionEsperada: revisionBase, puntajes,
        ...(!cerrar && registro?.idOperacion && { idOperacion: registro.idOperacion }),
      }, tipo);
      let guardada;
      if (cerrar) {
        guardada = await enviarPuntajes();
        if (guardada?.estado !== 'CERRADA' || guardada.total == null) {
          throw new Error('No se pudo confirmar la nota de cierre en el servidor.');
        }
        setCierreConfirmado({ clave: claveRespaldo, evaluacion: { ...guardada, puntajes } });
      } else {
        const resultado = await sincronizarBorrador({
          registro: { revisionBase, notas, idOperacion: registro?.idOperacion },
          enviar: async () => { guardada = await enviarPuntajes(); },
          consultarEvaluacion: async () => {
            guardada = await consultarEvaluacionActual();
            return guardada;
          },
          esErrorConexion: esErrorDeConexion,
        });
        if (resultado.resultado !== RESULTADO_SINCRONIZACION.SINCRONIZADO) {
          // El borrador cambió durante el intento: el guardado automático ya reintenta con lo nuevo.
          if (leerBorrador(claveRespaldo)?.actualizadoEn !== registro?.actualizadoEn) return;
          const pendiente = resultado.resultado === RESULTADO_SINCRONIZACION.PENDIENTE;
          const siguiente = pendiente ? ESTADO_LOCAL.PENDIENTE : ESTADO_LOCAL.CONFLICTO;
          if (pendiente) registrarResultado({ name: 'ErrorConexionApi' });
          if (guardarBorrador(claveRespaldo, { revisionBase, notas, estado: siguiente })) {
            setEstadoLocal(siguiente);
          } else {
            setCambiado(true);
            setAvisoRespaldo('No se pudo actualizar el respaldo en este dispositivo.');
          }
          return;
        }
      }
      registrarResultado(null);
      if (!cerrar && Number.isInteger(guardada?.revision)) {
        revisionBaseLocal.current = guardada.revision;
        setRevision(guardada.revision);
        setGuardadoServidor(true);
      }
      if (leerBorrador(claveRespaldo)?.actualizadoEn === registro?.actualizadoEn) {
        eliminarBorrador(claveRespaldo);
        setEstadoLocal(null);
        setCambiado(false);
        setAvisoRespaldo('');
      }
      setAviso({ tipo: 'exito', texto: cerrar
        ? 'Evaluación cerrada.' : 'Borrador guardado.' });
      setRecarga((actual) => actual + 1);
      return cerrar ? guardada : true;
    } catch (error) {
      registrarResultado(error);
      setAviso({ tipo: 'error', texto: error?.message ?? (cerrar ? 'No fue posible confirmar el cierre.' : 'No fue posible guardar el borrador.') });
    } finally { operacion.current = false; setGuardando(false); }
  }

  guardarRef.current = guardar;
  const sincronizacion = etiquetaSincronizacion({ estadoLocal, guardadoServidor, revision, sinConexion });

  return { evaluacion, editable, bloqueadoSinSesion, guardando, estadoLocal, cambiado, completo, cerrado, avisoRespaldo, aviso, sincronizacion, guardar, recuperarEdicion, seleccionNoDisponible, calificaciones, observaciones, cambiarNota, contextoCargado, claveRespaldo, confirmarCambio, estudiante };
}

function AccionesEvaluacion({ modelo, etiqueta, cierreSecundario, indicadores, subtotalEscrito, redDisponible, datos, sinConexion, estado, puedeSolicitar }) {
  const { editable, guardando, estadoLocal, cambiado, completo, cerrado, avisoRespaldo, aviso, sincronizacion, guardar, seleccionNoDisponible } = modelo;
  const estadoGuardado = guardando ? 'Sincronizando con el servidor…' : sincronizacion.texto;
  const hayCambiosPendientes = Boolean(cambiado || estadoLocal);
  async function guardarDesdeBoton() {
    const confirmado = !hayCambiosPendientes || await guardar();
    void DialogoGenares.fire({
      toast: true, position: 'top-end', timer: confirmado ? 2500 : 5000,
      showConfirmButton: false, showCloseButton: !confirmado,
      icon: confirmado ? 'success' : 'warning',
      title: confirmado ? 'Guardado' : 'Guardado sin confirmar',
      text: !hayCambiosPendientes ? 'No hay cambios pendientes de guardar.'
        : confirmado ? 'Tu borrador se guardó en el servidor.' : 'Revisa el estado del borrador para continuar.',
    });
  }
  return <>
            <div className={subtotalEscrito ? 'em-acciones em-barra-escrita' : 'em-acciones'}>
              {subtotalEscrito ? <div className="em-barra-estado">
                <div><strong>{subtotalEscrito}</strong><span>{indicadores.filter(({ id }) => modelo.calificaciones[id] != null && modelo.calificaciones[id] !== '').length} de {indicadores.length} indicadores</span></div>
                <p role="status">{cerrado ? 'Evaluación cerrada' : estadoGuardado}</p>
                {datos.puedeCerrarEvaluaciones && !cerrado && !completo && <p>Completa los indicadores para cerrar.</p>}
              </div> : <span role="status">{cerrado ? 'Nota confirmada' : estadoGuardado}</span>}
              <div className="em-botones">
                {estadoLocal === ESTADO_LOCAL.CONFLICTO && <button className="button button-outline" type="button"
                  disabled={sinConexion} onClick={() => void modelo.recuperarEdicion()}>Revisar conflicto</button>}
                <button className="button button-outline" type="button" data-nota-cerrada={cerrado ? true : undefined}
                  onClick={() => void guardarDesdeBoton()} disabled={cerrado || !editable || guardando || (hayCambiosPendientes && !redDisponible) || estadoLocal === ESTADO_LOCAL.CONFLICTO || indicadores.length === 0}>
                  <CloudUpload size={17} aria-hidden="true" />{guardando ? 'Guardando…' : 'Guardar borrador'}</button>
                {puedeSolicitar && modelo.evaluacion?.estado === 'CERRADA' && modelo.evaluacion.id
                  && !seleccionNoDisponible && !estado.desdeCopia && !sinConexion && (
                  <Link className="button button-outline" target="_blank" rel="noopener noreferrer"
                    to={`/auditoria/correcciones/nueva?evaluacion=${encodeURIComponent(modelo.evaluacion.id)}`}>
                    <FilePen size={16} aria-hidden="true" /> Solicitar corrección
                  </Link>
                )}
                {!cierreSecundario && datos.puedeCerrarEvaluaciones && !cerrado && <button className="button button-primary" type="button"
                  disabled={!editable || guardando || !completo || sinConexion || estado.desdeCopia || estadoLocal === ESTADO_LOCAL.CONFLICTO} onClick={() => void guardar(true)}>
                  {etiqueta === 'oral' ? 'Terminar de calificar' : 'Confirmar nota'}
                </button>}
              </div>
            </div>
            {!subtotalEscrito && datos.puedeCerrarEvaluaciones && !cerrado && !completo && <p className="em-ayuda">
              Completa todos los indicadores para cerrar.
            </p>}
            {!datos.puedeGuardarBorradores && <p className="em-ayuda"><ShieldAlert size={16}/> Para guardar, activa la identidad técnica local únicamente en tu base de desarrollo.</p>}
            {editable && (sinConexion || estado.desdeCopia) && <p>Conéctate para enviar el cierre definitivo de la evaluación.</p>}
            {seleccionNoDisponible && <p role="alert">El borrador seleccionado requiere una etapa, estudiante o evaluador que no está disponible con esta cuenta.</p>}
            {estadoLocal === ESTADO_LOCAL.CONFLICTO && <AlertaInstitucional tono="warning" titulo="Conflicto de borradores">
              {cerrado ? 'La evaluación está cerrada en el servidor. Puedes revisar qué quedó en tu copia local.'
                : 'La edición está en pausa. Revisa las diferencias y elige qué versión conservar.'}
            </AlertaInstitucional>}
            {avisoRespaldo && <p className="em-ayuda" role="status">{avisoRespaldo}</p>}
            {aviso && <p className={aviso.tipo === 'error' ? 'em-error' : 'em-exito'} role="status">{aviso.texto}</p>}
  </>;
}

function EvaluacionIntegrada({ tipo = 'ORAL', etapaInicial, evaluadorInicial }) {
  const { asignacionId, idEstudiante } = useParams();
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const independiente = parametros.get('vista') === 'independiente';
  const soloConsulta = parametros.get('modo') === 'consulta';
  const { puedeSolicitar } = usarCapacidadesCorrecciones();
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const [estado, setEstado] = useState({ status: 'cargando', datos: null, error: null });
  const [recarga, setRecarga] = useState(0);
  const [actualizando, setActualizando] = useState(false);
  const actualizacionManual = useRef(null);
  const [etapaId, setEtapaId] = useState(etapaInicial);
  const [estudianteId, setEstudianteId] = useState('');
  const [evaluadorId, setEvaluadorId] = useState(evaluadorInicial);
  const [resumenCierre, setResumenCierre] = useState(null);
  const { sinConexion, redDisponible, registrarResultado } = usarConexion();

  useEffect(() => {
    const abort = new AbortController();
    function avisarActualizacion(confirmada) {
      if (actualizacionManual.current !== asignacionId) return;
      actualizacionManual.current = null;
      setActualizando(false);
      void DialogoGenares.fire({
        toast: true, position: 'top-end', timer: confirmada ? 2500 : 5000,
        showConfirmButton: false, showCloseButton: !confirmada,
        icon: confirmada ? 'success' : 'warning',
        title: confirmada ? 'Actualizado' : 'No se pudo actualizar',
        text: confirmada ? 'Se consultó la versión vigente del servidor.' : 'No se pudo consultar la versión del servidor.',
      });
    }
    setEstado((previo) => estadoAlConsultarExpediente(previo, asignacionId));
    obtenerEvaluacionesMerDev(asignacionId, { signal: abort.signal })
      .then((datos) => {
        if (abort.signal.aborted) return;
        registrarResultado(null);
        guardarExpediente(asignacionId, datos);
        setEstado({ status: 'listo', datos, error: null, asignacionId });
        avisarActualizacion(true);
      })
      .catch((error) => {
        if (abort.signal.aborted) return;
        registrarResultado(error);
        const copia = esErrorDeConexion(error) || !redDisponible ? leerExpediente(asignacionId) : null;
        setEstado(copia ? { status: 'listo', datos: copia.datos, desdeCopia: true, asignacionId }
          : { status: 'error', datos: null, error, asignacionId });
        avisarActualizacion(false);
      });
    return () => abort.abort();
  }, [asignacionId, recarga, redDisponible, registrarResultado]);

  const datos = estado.datos;
  const etapasEditables = useMemo(() => (datos?.etapas ?? []).filter((e) =>
    (e.kind === tipo || e.kind === 'PERSONALIZADA') && e.scope === (tipo === 'ORAL' ? 'ESTUDIANTE_INDIVIDUAL' : 'TRABAJO_COMPARTIDO')), [datos, tipo]);
  const etapa = etapasEditables.find((e) => e.id === etapaId) ?? etapasEditables[0];
  const indicadores = useMemo(() => etapa?.categorias.flatMap((c) => c.indicadores) ?? [], [etapa]);
  const rubricaFormulario = useMemo(() => adaptarEtapaRubricaMer(etapa), [etapa]);
  const esSustentacion = etapa?.kind === 'ORAL';
  const bina = !soloConsulta && tipo === 'ORAL' && datos?.estudiantes.length === 2;
  const estudiante = bina ? datos.estudiantes[0] : datos?.estudiantes.find((e) => e.id === (estudianteId || idEstudiante)) ?? datos?.estudiantes[0];
  const estudianteActivo = datos?.estudiantes.find(({ id }) => id === (estudianteId || idEstudiante))?.id ?? estudiante?.id;
  const evaluadoresEtapa = datos?.evaluadoresPorEtapa?.[etapa?.id] ?? datos?.evaluadores ?? [];
  const evaluador = evaluadoresEtapa.find((e) => e.id === evaluadorId) ?? evaluadoresEtapa[0];
  const etiqueta = tipo === 'ORAL' ? 'oral' : 'escrita';
  const contexto = { asignacionId, tipo, etapa, indicadores, rubricaFormulario, datos, evaluador, evaluadorId, etapaId, idEstudiante, estado, setRecarga, sinConexion, redDisponible, registrarResultado, soloConsulta };
  const primero = usarEvaluacionIndividual({ ...contexto, estudiante });
  const segundo = usarEvaluacionIndividual({ ...contexto, activo: bina, estudiante: bina ? datos.estudiantes[1] : null });
  const modelos = bina ? [primero, segundo] : [primero];
  const notasCerradas = Boolean(etapa && modelos.every((modelo) => modelo.cerrado));
  const porEstudiante = Object.fromEntries(modelos.map((m) => [m.estudiante?.id, m]));
  const confirmarCambio = () => modelos.every((m) => m.confirmarCambio());
  const salidaAutorizada = useRef(false);
  const modelosActuales = useRef(modelos);
  modelosActuales.current = modelos;
  const hayCambiosPendientes = modelos.some((modelo) => modelo.cambiado || modelo.estadoLocal || modelo.guardando);
  useEffect(() => {
    if (!hayCambiosPendientes) return undefined;
    function advertirCierre(evento) {
      if (salidaAutorizada.current) return;
      evento.preventDefault();
      evento.returnValue = '';
    }
    window.addEventListener('beforeunload', advertirCierre);
    return () => window.removeEventListener('beforeunload', advertirCierre);
  }, [hayCambiosPendientes]);

  async function confirmarSalida(destino = independiente ? 'cerrar' : 'volver') {
    if (actualizando || modelos.some((modelo) => modelo.guardando)) return false;
    const borradores = modelos.filter((modelo) => modelo.cambiado || modelo.estadoLocal);
    const conflicto = borradores.some((modelo) => modelo.estadoLocal === ESTADO_LOCAL.CONFLICTO);
    const sinServidor = sinConexion || !redDisponible || estado.desdeCopia || estado.status === 'error';
    const puedeEnviar = borradores.length > 0 && !conflicto && !sinServidor;
    const cambiosEnRiesgo = borradores.some((modelo) => modelo.cambiado || !leerBorrador(modelo.claveRespaldo));
    const accion = destino === 'expediente' ? 'El expediente se abrirá en esta pestaña.'
      : destino === 'cerrar' ? 'La pestaña se cerrará.' : 'Regresarás a la pantalla anterior.';
    const continuar = destino === 'expediente' ? 'Ir al expediente' : 'Salir';
    const guardarYContinuar = destino === 'expediente' ? 'Guardar borrador e ir al expediente' : 'Guardar borrador y salir';
    const avisoConexion = sinServidor
      ? (destino === 'cerrar' ? ' El servidor no está disponible.' : ' La pantalla de destino podría no cargar mientras el servidor no esté disponible.')
      : '';
    let estadoSalida = modelos.some((modelo) => modelo.evaluacion)
      ? 'Tus cambios están guardados.' : 'No hay cambios pendientes en esta pestaña.';
    if (puedeEnviar) estadoSalida = 'Los cambios pendientes se guardarán como borrador antes de salir.';
    else if (cambiosEnRiesgo) estadoSalida = 'Hay cambios cuya copia no pudo guardarse. Quédate en la evaluación para protegerlos.';
    else if (conflicto) estadoSalida = 'Hay un conflicto pendiente. Tu borrador seguirá en este dispositivo y el servidor conservará su versión.';
    else if (borradores.length) estadoSalida = 'Tu borrador está guardado en este dispositivo y todavía falta sincronizarlo con el servidor.';
    const respuesta = await DialogoGenares.fire({
      icon: borradores.length || sinServidor ? 'warning' : 'question',
      title: '¿Salir de la evaluación?',
      text: `Estás a punto de salir de la evaluación. ${accion} ${estadoSalida}${avisoConexion}`,
      showConfirmButton: puedeEnviar || !cambiosEnRiesgo,
      showCancelButton: true,
      focusCancel: true,
      confirmButtonText: puedeEnviar ? guardarYContinuar : continuar,
      cancelButtonText: notasCerradas || soloConsulta ? 'Cancelar' : 'Seguir evaluando',
    });
    if (!respuesta.isConfirmed) return false;
    const porGuardar = puedeEnviar ? modelosActuales.current.filter((modelo) => modelo.cambiado || modelo.estadoLocal) : [];
    for (const modelo of porGuardar) {
      if (!(await modelo.guardar())) {
        await DialogoGenares.fire({ icon: 'warning', title: 'No se confirmó el guardado del borrador',
          text: 'La pestaña seguirá abierta para que puedas revisar el estado del guardado.' });
        return false;
      }
    }
    salidaAutorizada.current = true;
    return true;
  }
  async function irAlExpediente() {
    if (!(await confirmarSalida('expediente'))) return;
    const volver = origenConsultaValido(parametros.get('volver')) ?? '/mis-evaluaciones';
    navegar(`/trabajos/${asignacionId}?${new URLSearchParams({ vista: 'independiente', volver })}`, { replace: true });
  }
  const { calificaciones, observaciones, cambiarNota, editable, contextoCargado, claveRespaldo, guardando, estadoLocal, cerrado } = primero;

  const tieneNota = (modelo, id) => modelo.calificaciones[id] != null && modelo.calificaciones[id] !== '';
  const estadoNota = (modelo) => {
    if (modelo.cerrado) return 'Nota confirmada';
    if (modelo.bloqueadoSinSesion) return 'Sustentación sin programar';
    if (modelo.estadoLocal === ESTADO_LOCAL.CONFLICTO) return 'Requiere revisión';
    if (modelo.aviso?.tipo === 'error') return 'Envío pendiente';
    return modelo.estadoLocal ? 'Guardado en este dispositivo' : modelo.evaluacion ? 'Borrador' : 'Sin enviar';
  };
  function enfocarIndicador(modelo, formulario) {
    const indicador = indicadores.find(({ id }) => !tieneNota(modelo, id)) ?? indicadores[0];
    if (!indicador) return;
    const control = bina
      ? document.getElementById(`comparativa-${modelo.estudiante.id}-${indicador.id}`)
      : formulario?.elements.namedItem(indicador.id);
    if (bina) setEstudianteId(modelo.estudiante.id);
    requestAnimationFrame(() => {
      control?.focus({ preventScroll: true });
      control?.scrollIntoView({ block: 'center' });
    });
  }

  function abrirResumen(cierres, fallos = []) {
    const siguiente = modelos.find((m) => m.editable && m.estadoLocal !== ESTADO_LOCAL.CONFLICTO
      && !cierres.some(({ estudiante }) => estudiante.id === m.estudiante?.id));
    setResumenCierre({
      cierres, fallos, datos, evaluador, siguienteId: siguiente?.estudiante.id,
      etapa: { ...etapa, calificacionMaxima: etapa.calificacionMaxima ?? maximoEtapa(rubricaFormulario, etapa.id) },
    });
  }

  function continuarConSiguiente() {
    const siguiente = porEstudiante[resumenCierre.siguienteId];
    setResumenCierre(null);
    if (siguiente?.editable && siguiente.estadoLocal !== ESTADO_LOCAL.CONFLICTO) {
      enfocarIndicador(siguiente);
    }
  }

  async function revisar(formulario) {
    const restantes = modelos.filter((m) => !m.cerrado);
    const listos = restantes.filter((m) => m.editable && m.completo && m.estadoLocal !== ESTADO_LOCAL.CONFLICTO);
    const buscarPendiente = () => {
      const pendiente = restantes.find((m) => !m.completo && m.editable);
      if (pendiente) enfocarIndicador(pendiente, formulario);
    };
    if (!listos.length && restantes.some((m) => m.editable && !m.completo)) return buscarPendiente();
    const conectado = redDisponible && !sinConexion && !estado.desdeCopia;
    const respuesta = await DialogoGenares.fire({
      title: 'Revisar calificaciones',
      text: modelos.map((m) => `${m.estudiante?.nombre}: ${sumarCalificaciones(m.calificaciones, indicadores).toFixed(2)} / ${maximoEtapa(rubricaFormulario, etapa.id).toFixed(2)} · ${estadoNota(m)}`).join(' | '),
      showConfirmButton: conectado && listos.length > 0,
      confirmButtonText: listos.length === 1 ? `Enviar nota de ${listos[0].estudiante.nombre}` : 'Enviar ambas notas',
      showCancelButton: true,
      cancelButtonText: conectado ? 'Seguir calificando' : 'Volver al borrador',
      footer: conectado ? undefined : 'Conéctate para enviar las notas definitivas.',
    });
    if (!respuesta.isConfirmed) return buscarPendiente();
    const cierres = [];
    const fallos = [];
    for (const modelo of listos) {
      const guardada = await modelo.guardar(true, true);
      if (guardada) cierres.push({ estudiante: modelo.estudiante, total: guardada.total });
      else fallos.push(modelo.estudiante.nombre);
    }
    if (cierres.length) abrirResumen(cierres, fallos);
    else if (fallos.length) await DialogoGenares.fire({ icon: 'error', title: 'Cierre sin confirmar',
      text: 'Revisa el estado de las evaluaciones y recarga la información antes de reintentar.' });
  }

  const detalleEtapa = etapa
    ? [etapa.codigo, etapa.porcentaje == null ? null : `${Number(etapa.porcentaje)} %`].filter(Boolean).join(' · ')
    : '';
  const tituloEvaluacion = etapa?.tituloPresentacion || (etapa?.kind === 'PERSONALIZADA'
    ? etapa.nombre
    : tipo === 'ESCRITA' ? 'Revisión proyecto escrito' : 'Sustentación del proyecto');
  const etiquetaParte = etapa?.etiquetaParte ?? (etapa && etapa.kind !== 'PERSONALIZADA'
    ? `Parte ${['I', 'II', 'III', 'IV', 'V'][etapa.orden - 1] ?? etapa.orden}` : '');
  const subtituloModalidad = datos?.subtituloModalidad || (datos?.modalidad ? `Modalidad ${datos.modalidad}` : '');

  return <div className="evaluaciones-mer-page">
    <div className={`em-cabecera-sticky${independiente ? ' em-cabecera-independiente' : ''}`} id="em-inicio" tabIndex={-1}>
    <EncabezadoPagina title={<>
      {tituloEvaluacion}
      {detalleEtapa && <span className="em-cabecera-detalle-etapa">{detalleEtapa}</span>}
    </>}
      description={datos?.tema}
      actions={<><BotonVolver respaldo="/mis-evaluaciones" cerrarPestana={independiente}
        antesDeVolver={() => {
          if (!notasCerradas) return confirmarSalida();
          salidaAutorizada.current = true;
          return true;
        }}
        disabled={actualizando || modelos.some((modelo) => modelo.guardando)} />
        <button className="button button-outline" type="button" data-nota-cerrada={notasCerradas ? true : undefined}
          disabled={notasCerradas || actualizando || estado.status === 'cargando' || modelos.some((modelo) => modelo.guardando)} onClick={() => {
          if (!confirmarCambio()) return;
          actualizacionManual.current = asignacionId;
          setActualizando(true);
          setRecarga((actual) => actual + 1);
        }}><RefreshCw size={16} aria-hidden="true" /> {actualizando ? 'Actualizando…' : 'Actualizar'}</button>
      </>} />
    </div>
    {estado.desdeCopia && <p role="status">Expediente recuperado de este dispositivo. El cierre estará disponible al volver a consultar el servidor.</p>}
    {estado.status === 'cargando' && <div className="card" role="status">Consultando rúbrica y evaluaciones…</div>}
    {estado.status === 'error' && <AlertaInstitucional tono="danger" titulo="No se pudo cargar la rúbrica">{estado.error?.message ?? 'Error de consulta.'}</AlertaInstitucional>}
    {resumenCierre && <ResumenCierreEvaluacion asignacionId={asignacionId} datos={datos ?? resumenCierre.datos}
      resumen={resumenCierre} redDisponible={redDisponible} alCerrar={() => setResumenCierre(null)}
      alSiguiente={porEstudiante[resumenCierre.siguienteId]?.editable ? continuarConSiguiente : undefined} />}
    {estado.status === 'listo' && datos && <>
      <div className="em-encabezado-institucional">
        <strong>{datos.encabezadoInstitucional || 'Rúbrica de evaluación de trabajo de integración curricular'}</strong>
        {subtituloModalidad && <span>{subtituloModalidad}</span>}
        {etiquetaParte && <span>{etiquetaParte}</span>}
      </div>
      <section className="card em-seccion">
        <div className="em-tarjeta-contexto">
        <div className="em-contexto-escrito">
          <h2><UserRound size={20} aria-hidden="true" /> {(tipo === 'ESCRITA' || bina
            ? datos.estudiantes.map(({ nombre }) => nombre).join(' / ') : estudiante?.nombre) || 'Sin estudiantes registrados'}</h2>
          {tipo === 'ESCRITA' && datos.estudiantes.length > 1 && <p>La calificación se aplica a ambos estudiantes.</p>}
        </div>
        <div className="em-selectores">
          {tipo === 'ORAL' && !bina && !soloConsulta && datos.estudiantes.length > 1 && <div className="field">
            <label htmlFor="em-estudiante">Estudiante</label>
            <select className="select" id="em-estudiante" value={estudiante?.id ?? ''} onChange={(e) => {
              if (confirmarCambio()) setEstudianteId(e.target.value);
            }}>{datos.estudiantes.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select>
          </div>}
          {soloConsulta || evaluadoresEtapa.length === 1 ? <p className="em-evaluador-actual">{notasCerradas ? 'Evaluó' : 'Evalúa'} <strong>{evaluador?.nombre}</strong></p> : <div className="field"><label htmlFor="em-evaluador">Evaluador</label>
            <select className="select" id="em-evaluador" value={evaluador?.id ?? ''} onChange={(e) => {
              if (confirmarCambio()) { setEvaluadorId(e.target.value); }
            }}>{evaluadoresEtapa.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></div>}
          {!soloConsulta && etapasEditables.length > 1 && <div className="field"><label htmlFor="em-etapa">Etapa</label>
            <select className="select" id="em-etapa" value={etapa?.id ?? ''} onChange={(e) => {
              if (confirmarCambio()) { setEtapaId(e.target.value); }
            }}>{etapasEditables.map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}</select></div>}
        </div>
        {bina && <div className="em-seleccion-bina" aria-label="Estudiante en pantalla" role="group">
          {modelos.map((modelo) => <button className="button button-outline" type="button" key={modelo.estudiante.id}
            aria-pressed={modelo.estudiante.id === estudianteActivo}
            onClick={() => setEstudianteId(modelo.estudiante.id)}>
            {modelo.estudiante.nombre} · {modelo.cerrado ? 'Nota confirmada' : estadoNota(modelo)}
          </button>)}
        </div>}
        {notasCerradas && !bina && <div className="em-contexto-etapa">
          <strong>Nota confirmada{primero.evaluacion?.total != null ? ` · ${primero.evaluacion.total} / ${maximoEtapa(rubricaFormulario, etapa.id).toFixed(2)}` : ''}</strong>
          {primero.evaluacion?.cerradaEn && <small> · {new Date(primero.evaluacion.cerradaEn).toLocaleString('es-CO')}</small>}
        </div>}
        {tipo === 'ESCRITA' && etapa?.descripcion && <div className="em-contexto-escrito em-contexto-etapa">
          <p>{etapa.descripcion}</p>
        </div>}
        </div>
        {esSustentacion && modelos.every((m) => m.bloqueadoSinSesion && !m.cerrado) ?
          <EstadoVacio title="Sustentación sin programar" description="Programa la sustentación para habilitar la calificación oral." /> :
          !etapa ? <EstadoVacio title="Sin etapa" description="Esta rúbrica no tiene una etapa para esta evaluación."/> :
          <form noValidate onSubmit={(evento) => { evento.preventDefault(); }} className={esSustentacion ? 'em-form em-oral' : 'em-form em-escrita'}>
            {bina ? <FormularioRubricaComparativa rubrica={rubricaFormulario} etapaId={etapa.id}
              mostrarObservaciones={!esSustentacion} mostrarCabecera={false} estudianteActivo={estudianteActivo}
              estudiantes={datos.estudiantes.map((e) => ({ ...e, nombres: e.nombre, apellidos: '' }))}
              formularios={porEstudiante}
              estados={Object.fromEntries(modelos.map((m) => [m.estudiante.id, {
                cerrado: m.cerrado, bloqueado: !m.editable || m.guardando || m.contextoCargado !== m.claveRespaldo || m.estadoLocal === ESTADO_LOCAL.CONFLICTO,
              }]))}
              alCambiarCalificacion={(persona, id, valor) => porEstudiante[persona].cambiarNota(id, 'score', valor)}
              alCambiarObservacion={(persona, id, valor) => porEstudiante[persona].cambiarNota(id, 'observation', valor)}
            /> : <FormularioRubrica
              rubrica={rubricaFormulario}
              etapa={etapa.id}
              calificaciones={calificaciones}
              observaciones={observaciones}
              alCambiarCalificacion={(id, valor) => cambiarNota(id, 'score', valor)}
              alCambiarObservacion={(id, valor) => cambiarNota(id, 'observation', valor)}
              readOnly={!editable || contextoCargado !== claveRespaldo}
              guardadoEnCurso={guardando}
              bloqueoEdicion={estadoLocal === ESTADO_LOCAL.CONFLICTO}
              showObservations={!esSustentacion}
              showCompletionState={!esSustentacion}
              nombreParaRueda={esSustentacion ? estudiante?.nombre : undefined}
              preservarPrecision
              mostrarEtiquetaCerrada={Boolean(cerrado)}
              mostrarCabecera={false}
              className="em-rubrica-formulario"
              idPrefix="em-mer-oral"
            />}
            {modelos.map((modelo) => <section className="em-controles-evaluacion" key={modelo.estudiante?.id ?? 'escrita'}
              data-inactivo-movil={bina && modelo.estudiante.id !== estudianteActivo ? 'true' : undefined}>
              {bina && <h3>{modelo.estudiante.nombre} · {estadoNota(modelo)} · {modelo.evaluacion?.estado === 'CERRADA' && modelo.evaluacion.total != null
                ? modelo.evaluacion.total : sumarCalificaciones(modelo.calificaciones, indicadores).toFixed(2)} / {maximoEtapa(rubricaFormulario, etapa.id).toFixed(2)}</h3>}
              {esSustentacion && indicadores.length > 0 && (!modelo.cerrado || Object.values(modelo.observaciones).some(Boolean)) && <details className="em-comentario">
                <summary>Comentario final de {modelo.estudiante?.nombre} (opcional){modelo.observaciones[indicadores.at(-1).id] ? ' · registrado' : ''}</summary>
                <textarea className="textarea" rows={2} aria-label={`Comentario final de ${modelo.estudiante?.nombre}`}
                  value={modelo.observaciones[indicadores.at(-1).id] ?? ''}
                  disabled={modelo.guardando}
                  readOnly={!modelo.editable || modelo.contextoCargado !== modelo.claveRespaldo || modelo.estadoLocal === ESTADO_LOCAL.CONFLICTO}
                  onChange={(e) => modelo.cambiarNota(indicadores.at(-1).id, 'observation', e.target.value)} />
                {indicadores.slice(0, -1).filter((i) => modelo.observaciones[i.id]).map((i) =>
                  <p key={i.id}><strong>{i.label || i.descripcion}</strong> · {modelo.observaciones[i.id]}</p>)}
              </details>}
              <AccionesEvaluacion {...contexto} puedeSolicitar={puedeSolicitar} modelo={modelo} etiqueta={etiqueta} cierreSecundario={tipo === 'ORAL'}
                subtotalEscrito={tipo === 'ESCRITA' ? `${sumarCalificaciones(modelo.calificaciones, indicadores).toFixed(2)} / ${maximoEtapa(rubricaFormulario, etapa.id).toFixed(2)}` : undefined} />
              {tipo === 'ORAL' && modelo.evaluacion?.estado === 'CERRADA' && modelo.evaluacion.total != null && !estado.desdeCopia && (
                <button className="button button-outline" type="button"
                  onClick={() => abrirResumen([{ estudiante: modelo.estudiante, total: modelo.evaluacion.total }])}>
                  Ver resumen de cierre de {modelo.estudiante.nombre}
                </button>
              )}
            </section>)}
            {tipo === 'ORAL' && !soloConsulta && !notasCerradas && datos.puedeCerrarEvaluaciones && <section className="em-revision" aria-label="Avance de calificación">
              <div className="em-revision-avance">
                {modelos.map((m) => (
                  <div key={m.estudiante?.id}>
                    <strong>{m.estudiante?.nombre}</strong>
                    <span>{estadoNota(m)} · {indicadores.filter(({ id }) => tieneNota(m, id)).length}/{indicadores.length}</span>
                  </div>
                ))}
              </div>
              {modelos.some((m) => m.editable && !m.completo && m.estadoLocal !== ESTADO_LOCAL.CONFLICTO) && (
                <button type="button" className="button button-outline" onClick={(evento) => {
                  const pendientes = modelos.filter((m) => m.editable && !m.completo && m.estadoLocal !== ESTADO_LOCAL.CONFLICTO);
                  const siguiente = pendientes.find((m) => m.estudiante?.id === estudianteActivo) ?? pendientes[0];
                  if (siguiente) enfocarIndicador(siguiente, evento.currentTarget.form);
                }}>Siguiente indicador pendiente</button>
              )}
              <button type="button" className="button button-primary" disabled={modelos.every((m) => m.cerrado) || modelos.some((m) => m.guardando)}
                onClick={(evento) => void revisar(evento.currentTarget.form)}>
                {esSustentacion ? 'Revisar y terminar' : 'Revisar y confirmar notas'}
              </button>
            </section>}
          </form>}
      </section>
      <div className="em-volver"><button className="button button-outline" type="button"
        disabled={actualizando || modelos.some((modelo) => modelo.guardando)}
        onClick={() => void irAlExpediente()}>Ir al expediente</button></div>
    </>}
    <BotonSubirPagina visible={mostrarSubir} desplazarHasta={desplazarHasta}
      idInicio="em-inicio" etiqueta="Subir al inicio de la evaluación" />
  </div>;
}
