import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Eye, Plus, RefreshCw, Save, Trash2, X } from 'lucide-react';
import { CONFIGURACION_DIALOGOS, DialogoGenares as Swal } from '../components/dialogos';
import { AlertaInstitucional, EncabezadoPagina } from '../components/interfaz';
import { FUENTE_RUBRICAS } from '../../infrastructure/config/rubricas';
import {
  agregarCategoriaRubrica,
  agregarEtapaRubrica,
  agregarIndicadorRubrica,
  cambiarCategoriaRubrica,
  cambiarEtapaRubrica,
  cambiarIndicadorRubrica,
  cambiarModoEsquemaRubrica,
  crearEsquemaInicialRubrica,
  crearEstructuraInicialRubrica,
  ESQUEMA_CALIFICACION,
  eliminarCategoriaRubrica,
  eliminarEtapaRubrica,
  eliminarIndicadorRubrica,
  formatearCentesimas,
  moverElementoRubrica,
  pesosEtapasPorValor,
  resumenEsquemaRubrica,
  resumenPonderacionEtapa,
  subtotalCategoriaCompleta,
  validarRubricaCompleta,
} from '../../domain/creacionRubricaCompleta';
import { prepararClonVersionRubrica } from '../../domain/clonacionVersionRubrica';
import { usarAdvertenciaCambiosSinGuardar } from '../../domain/cambiosSinGuardar';
import { cargarCarrerasApi } from '../services/carrerasApi';
import {
  cargarCapacidadesRubricasApi,
  cargarCatalogosRubricasApi,
  consultarTextosCalificacion,
  obtenerPlantillaRubricaWord,
  cargarRubricasApi,
  crearRubricaCompletaApi,
  crearVersionCompletaRubricaApi,
} from '../services/rubricasApi';
import { usarDesplazamientoPagina } from '../components/DesplazamientoPagina';
import { BotonPdf } from '../components/BotonPdf';
import { obtenerPdfVistaPreviaRubrica } from '../services/documentosApi';
import './rubricaCompleta.css';

const SCOPE_OPTIONS = [
  { value: 'TRABAJO_COMPARTIDO', label: 'Por trabajo (se traspasa a cada estudiante)' },
  { value: 'ESTUDIANTE_INDIVIDUAL', label: 'Por estudiante' },
];

function numeroRomano(numero) {
  const cifras = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'],
    [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let resultado = '';
  for (const [valor, simbolo] of cifras) {
    resultado += simbolo.repeat(Math.floor(numero / valor));
    numero %= valor;
  }
  return resultado;
}

function letraCategoria(indice) {
  const letra = String.fromCharCode(65 + indice % 26);
  return indice < 26 ? letra : letraCategoria(Math.floor(indice / 26) - 1) + letra;
}

function ponderacionEscrita(entrada, maximo) {
  const valor = entrada.replace(',', '.');
  if (!/^\d{0,3}(?:\.\d{0,2})?$/.test(valor) || Number(valor) > maximo) return null;
  return valor.startsWith('.') ? '0' + valor : valor;
}

function resumenArchivoImportado(archivo, etapas, escalaFinal, avisos, subtituloModalidad) {
  const resumen = document.createElement('div');
  resumen.className = 'rubrica-resumen-importacion';
  function agregar(padre, etiqueta, texto) {
    const elemento = document.createElement(etiqueta);
    elemento.textContent = texto;
    padre.append(elemento);
    return elemento;
  }

  agregar(resumen, 'p', `${archivo.name} · ${etapas.length} etapas · ${escalaFinal ? `Escala sobre ${escalaFinal}` : 'Escala por confirmar'}`);
  if (subtituloModalidad) agregar(resumen, 'p', subtituloModalidad);
  for (const etapa of etapas) {
    const detalle = agregar(resumen, 'details', '');
    const { total } = resumenPonderacionEtapa(etapa);
    const puntos = etapa.valor || (total !== null ? formatearCentesimas(total) : '');
    const peso = etapa.porcentaje ? ` · ${etapa.porcentaje} %` : '';
    const titulo = agregar(detalle, 'summary', etapa.nombre);
    agregar(titulo, 'small', `${puntos ? `${puntos} puntos` : 'Puntos por revisar'}${peso} · ${etapa.categorias.length} categorías`);
    const categorias = agregar(detalle, 'ul', '');
    for (const categoria of etapa.categorias) {
      const subtotal = subtotalCategoriaCompleta(categoria);
      const valor = subtotal === null ? 'puntos por revisar' : `${formatearCentesimas(subtotal)} puntos`;
      agregar(categorias, 'li', `${categoria.nombre} · ${valor} · ${categoria.indicadores.length} indicadores`);
    }
  }
  if (avisos.length) {
    agregar(resumen, 'strong', 'Por verificar');
    const lista = agregar(resumen, 'ul', '');
    for (const aviso of avisos) agregar(lista, 'li', aviso);
  }
  agregar(resumen, 'small', 'Aceptar reemplaza las etapas del editor con la estructura detectada.');
  return resumen;
}

export function enfocarResumenErroresRubrica(documento = globalThis.document) {
  const titulo = documento?.getElementById('rubrica-completa-errors-title');
  if (!titulo) return false;
  titulo.focus();
  return true;
}

function vigenteActual(versiones, modalidadId, periodoId, carreraId) {
  if (!modalidadId || !periodoId || !carreraId) return null;
  return versiones.find((version) => (
    version.modalidadId === modalidadId
    && version.periodoId === periodoId
    && version.carreras?.some((carrera) => carrera.id === carreraId && carrera.vigente)
  ))?.id ?? null;
}

function mensajeError(error) {
  if (error?.status === 409) return 'La revisión de una carrera o su vigencia cambió mientras preparaba esta rúbrica. Sus datos siguen en el editor; actualice carreras y vigencias antes de volver a guardar.';
  if (error?.status === 400) return error.message || 'Algunos datos no son válidos. Revise las etapas y sus ponderaciones.';
  if (error?.status === 401) return 'Su perfil no tiene permiso para guardar esta rúbrica.';
  if (error?.status === 403) return 'Su perfil no tiene permiso para crear versiones de rúbrica. Sus cambios siguen en el editor.';
  if (error?.status >= 500) return 'No se pudo completar el guardado. Sus cambios siguen en el editor.';
  return error?.message || 'No fue posible guardar la rúbrica. Sus datos siguen en el editor.';
}

function BotonesOrden({ etiqueta, indice, longitud, bloqueado, mover, eliminar }) {
  return <div className="rubrica-completa-actions" role="group" aria-label={`Acciones de ${etiqueta}`}>
    <button className="button button-outline button-sm" type="button" disabled={bloqueado || indice === 0} aria-label={`Subir ${etiqueta}`} onClick={() => mover(-1)}><ArrowUp size={15} aria-hidden="true" /></button>
    <button className="button button-outline button-sm" type="button" disabled={bloqueado || indice === longitud - 1} aria-label={`Bajar ${etiqueta}`} onClick={() => mover(1)}><ArrowDown size={15} aria-hidden="true" /></button>
    <button className="button button-outline button-sm rubrica-completa-delete" type="button" disabled={bloqueado} aria-label={`Eliminar ${etiqueta}`} onClick={eliminar}><Trash2 size={15} aria-hidden="true" /></button>
  </div>;
}

export default function PaginaNuevaRubrica() {
  const navigate = useNavigate();
  const { idRubrica, idVersion } = useParams();
  const clonandoVersion = Boolean(idRubrica && idVersion);
  const esApi = FUENTE_RUBRICAS === 'api';
  const [contexto, setContexto] = useState(null);
  const [cargando, setCargando] = useState(esApi);
  const [actualizando, setActualizando] = useState(false);
  const [errorCarga, setErrorCarga] = useState(null);
  const [datos, setDatos] = useState(() => ({
    modalidadId: '', periodoId: '', nombre: '', version: '', escalaFinal: null, esquema: crearEsquemaInicialRubrica(), etapas: crearEstructuraInicialRubrica(),
  }));
  const [seleccionCarreras, setSeleccionCarreras] = useState({});
  const [tieneCambios, setTieneCambios] = useState(false);
  const [intentoGuardar, setIntentoGuardar] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [conflicto, setConflicto] = useState(false);
  const [anuncio, setAnuncio] = useState('');
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const [descargandoPlantilla, setDescargandoPlantilla] = useState(false);
  const [archivoRubrica, setArchivoRubrica] = useState(null);
  const selectorArchivoRubrica = useRef(null);
  const accionArchivoRubrica = useRef(null);
  const [importando, setImportando] = useState(false);
  const [importacion, setImportacion] = useState(null);
  const lecturaEnCurso = useRef(null);
  const envioEnCurso = useRef(false);
  const versionPrecargada = useRef(null);
  usarAdvertenciaCambiosSinGuardar(tieneCambios, () => setTieneCambios(false));
  useEffect(() => () => lecturaEnCurso.current?.abort(), []);

  const cargarContexto = useCallback(async (signal) => {
    if (!esApi) return;
    setActualizando(true);
    setCargando(true);
    setErrorCarga(null);
    try {
      const [rubricas, capacidades, catalogos, carreras, textos] = await Promise.all([
        cargarRubricasApi({ signal }),
        cargarCapacidadesRubricasApi({ signal }),
        cargarCatalogosRubricasApi({ signal }),
        cargarCarrerasApi({ signal }),
        consultarTextosCalificacion({ signal }),
      ]);
      if (signal?.aborted) return;
      const nuevoContexto = { rubricas, capacidades, catalogos, textos, carreras: carreras.filter((carrera) => carrera.estaActivo) };
      setContexto(nuevoContexto);
      setDatos((actual) => actual.escalaFinal == null ? { ...actual, escalaFinal: textos.escalaPredeterminada } : actual);
      setErrorCarga(null);
      return nuevoContexto;
    } catch (error) {
      if (signal?.aborted || error?.name === 'AbortError') return;
      setErrorCarga(error instanceof Error ? error : new Error('No fue posible consultar los datos de configuración.'));
      return false;
    } finally {
      if (!signal?.aborted) {
        setCargando(false);
        setActualizando(false);
      }
    }
  }, [esApi]);

  const versionBase = clonandoVersion
    ? contexto?.rubricas.find((version) => version.id === idVersion && version.idRubrica === idRubrica)
    : null;

  useEffect(() => {
    if (!clonandoVersion || !versionBase || versionPrecargada.current === idVersion) return;
    const clon = prepararClonVersionRubrica(versionBase);
    setDatos(clon.datos);
    setSeleccionCarreras(clon.seleccionCarreras);
    setIntentoGuardar(false);
    setTieneCambios(false);
    versionPrecargada.current = idVersion;
  }, [clonandoVersion, idVersion, versionBase]);

  useEffect(() => {
    if (!esApi) return undefined;
    const controlador = new AbortController();
    cargarContexto(controlador.signal);
    return () => controlador.abort();
  }, [esApi, cargarContexto]);

  const puedeCrear = Boolean(
    esApi
    && contexto?.capacidades.puedeAdministrar,
  );
  const carrerasActivas = contexto?.carreras ?? [];
  const carrerasElegidas = useMemo(() => carrerasActivas.filter((carrera) => seleccionCarreras[carrera.id]), [carrerasActivas, seleccionCarreras]);
  const carrerasDto = carrerasElegidas.map((carrera) => ({
    carreraId: carrera.id,
    revision: carrera.revision,
    vigente: !importacion && seleccionCarreras[carrera.id].vigente,
    vigenciaEsperada: { versionId: vigenteActual(contexto?.rubricas ?? [], datos.modalidadId, datos.periodoId, carrera.id) },
  }));
  const formulario = {
    ...datos,
    version: clonandoVersion ? 'V1' : datos.version,
    carreras: carrerasDto,
  };
  const errores = useMemo(() => intentoGuardar ? validarRubricaCompleta(formulario) : [], [
    intentoGuardar, datos, carrerasDto,
  ]);
  const resumenes = datos.etapas.map((etapa) => resumenPonderacionEtapa(etapa));
  const modoEsquema = datos.esquema?.modo ?? ESQUEMA_CALIFICACION.SUMA;
  const resumenEsquema = resumenEsquemaRubrica(datos);
  // Peso de cada etapa en la nota final: el elegido («porcentajes») o según lo que vale («sumar puntos»).
  const pesos = modoEsquema === ESQUEMA_CALIFICACION.PORCENTAJES
    ? (resumenEsquema.estado === 'completa' ? datos.etapas.map((etapa) => Number(etapa.porcentaje)) : null)
    : pesosEtapasPorValor(resumenes.map(({ total }) => total));

  function cambiarEsquema(transformar) {
    setDatos((actual) => transformar(actual));
    setTieneCambios(true);
  }

  function cambiarDato(campo, valor) {
    setDatos((actual) => ({ ...actual, [campo]: valor }));
    setTieneCambios(true);
  }

  function cambiarPonderacionEtapa(claveLocal, campo, entrada) {
    const valor = ponderacionEscrita(entrada, 100);
    if (valor !== null) cambiarEtapas(cambiarEtapaRubrica(datos.etapas, claveLocal, { [campo]: valor }));
  }

  function cambiarEtapas(etapas) {
    setDatos((actual) => ({ ...actual, etapas }));
    setTieneCambios(true);
  }

  async function descargarPlantillaWord() {
    setDescargandoPlantilla(true);
    try {
      const url = URL.createObjectURL(await obtenerPlantillaRubricaWord());
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'RUBRICA DEFENSA TRABAJO IC 5 PUNTOS.docx';
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'No se pudo descargar el Word', text: error.message });
    } finally {
      setDescargandoPlantilla(false);
    }
  }

  async function importarArchivo() {
    const archivo = archivoRubrica;
    if (!archivo || !puedeCrear || clonandoVersion || lecturaEnCurso.current || envioEnCurso.current) return;
    const controlador = new AbortController();
    const { signal } = controlador;
    lecturaEnCurso.current = controlador;
    setImportando(true);
    try {
      const { importarRubricaArchivo } = await import('../../infrastructure/repositories/importarRubricaArchivo');
      const { etapas, esquema, escalaFinal, avisos, encabezadoInstitucional, subtituloModalidad } = await importarRubricaArchivo(archivo, { signal });
      const observaciones = escalaFinal ? avisos : [...avisos, 'Confirma la escala final de la rúbrica.'];
      const confirmacion = await Swal.fire({
        title: 'Revisar estructura detectada',
        html: resumenArchivoImportado(archivo, etapas, escalaFinal, observaciones, subtituloModalidad),
        showCancelButton: true,
        showDenyButton: true,
        focusCancel: true,
        confirmButtonText: 'Aceptar y cargar',
        cancelButtonText: 'Volver',
        denyButtonText: 'Elegir otro archivo',
        customClass: { ...CONFIGURACION_DIALOGOS.customClass, denyButton: 'button button-outline' },
      });
      if (signal.aborted) return;
      if (confirmacion.isDenied) {
        selectorArchivoRubrica.current.value = '';
        setArchivoRubrica(null);
        requestAnimationFrame(() => accionArchivoRubrica.current?.focus());
        return;
      }
      if (!confirmacion.isConfirmed) return;
      setDatos((actual) => ({ ...actual, etapas, esquema, escalaFinal: escalaFinal ?? actual.escalaFinal,
        encabezadoInstitucional, subtituloModalidad }));
      setSeleccionCarreras((actual) => Object.fromEntries(Object.keys(actual).map((carreraId) => [carreraId, { vigente: false }])));
      selectorArchivoRubrica.current.value = '';
      setArchivoRubrica(null);
      setImportacion({ nombre: archivo.name, avisos: observaciones });
      setIntentoGuardar(false);
      setTieneCambios(true);
      requestAnimationFrame(() => document.getElementById('rubrica-importacion-revision')?.focus());
    } catch (error) {
      if (!signal.aborted) await Swal.fire({
        icon: 'error',
        title: 'No se pudo importar la rúbrica',
        text: error?.message ?? 'No se pudo leer el archivo seleccionado.',
      });
    } finally {
      lecturaEnCurso.current = null;
      if (!signal.aborted) setImportando(false);
    }
  }

  function actualizarCarrera(carreraId, seleccionado) {
    setSeleccionCarreras((actual) => {
      const siguiente = { ...actual };
      if (seleccionado) siguiente[carreraId] = siguiente[carreraId] ?? { vigente: false };
      else delete siguiente[carreraId];
      return siguiente;
    });
    setTieneCambios(true);
  }

  function cambiarVigencia(carreraId, vigente) {
    setSeleccionCarreras((actual) => ({ ...actual, [carreraId]: { ...actual[carreraId], vigente } }));
    setTieneCambios(true);
  }

  function quitarEtapa(etapa, nombre) {
    return eliminarConConfirmacion(nombre, 'También se eliminarán sus categorías e indicadores.',
      () => cambiarEtapas(eliminarEtapaRubrica(datos.etapas, etapa.claveLocal)), 'agregar-etapa-rubrica');
  }

  async function eliminarConConfirmacion(etiqueta, detalle, eliminar, enfocarId) {
    const confirmacion = await Swal.fire({
      icon: 'warning', title: `Eliminar ${etiqueta}`, text: detalle,
      showCancelButton: true, confirmButtonText: 'Eliminar', cancelButtonText: 'Conservar', reverseButtons: true,
    });
    if (!confirmacion.isConfirmed) return;
    eliminar();
    setTieneCambios(true);
    setAnuncio(`${etiqueta} eliminada del editor.`);
    requestAnimationFrame(() => document.getElementById(enfocarId)?.focus());
  }

  async function cancelar() {
    if (tieneCambios) {
      const confirmacion = await Swal.fire({
        icon: 'warning', title: clonandoVersion ? '¿Descartar esta nueva versión?' : '¿Descartar la rúbrica?',
        text: 'Los datos escritos en este editor se perderán.',
        showCancelButton: true,
        confirmButtonText: 'Descartar y salir',
        cancelButtonText: 'Seguir editando',
        reverseButtons: true,
        focusCancel: true,
        customClass: {
          confirmButton: 'button button-outline genares-dialog-confirm',
          cancelButton: 'button button-primary genares-dialog-cancel',
        },
      });
      if (!confirmacion.isConfirmed) return;
    }
    setTieneCambios(false);
    navigate('/rubricas');
  }

  async function recargarVersionBase() {
    const confirmacion = await Swal.fire({
      icon: 'warning',
      title: 'Descartar cambios y recargar versión base',
      text: 'Se reemplazarán la estructura editada, la revisión base y las vigencias con la versión actual.',
      showCancelButton: true,
      confirmButtonText: 'Descartar y recargar',
      cancelButtonText: 'Seguir editando',
      reverseButtons: true,
    });
    if (!confirmacion.isConfirmed) return;
    const actualizado = await cargarContexto();
    const baseActualizada = actualizado?.rubricas.find((version) => version.id === idVersion && version.idRubrica === idRubrica);
    if (!baseActualizada) {
      setErrorCarga(new Error('La versión base ya no está disponible en la familia consultada.'));
      return;
    }
    const clon = prepararClonVersionRubrica(baseActualizada);
    setDatos(clon.datos);
    setSeleccionCarreras(clon.seleccionCarreras);
    setTieneCambios(false);
    setIntentoGuardar(false);
    setConflicto(false);
    versionPrecargada.current = idVersion;
  }

  async function guardar(evento) {
    evento.preventDefault();
    if (!puedeCrear || guardando || envioEnCurso.current || lecturaEnCurso.current || conflicto || actualizando || (clonandoVersion && !versionBase)) return;
    envioEnCurso.current = true;
    setIntentoGuardar(true);
    const problemas = validarRubricaCompleta(formulario);
    if (problemas.length) {
      requestAnimationFrame(() => enfocarResumenErroresRubrica(document));
      envioEnCurso.current = false;
      return;
    }
    const vigencias = carrerasDto.filter((carrera) => carrera.vigente).map((carrera) => (
      carrerasActivas.find((elemento) => elemento.id === carrera.carreraId)?.nombre
    )).filter(Boolean);
    const confirmacion = await Swal.fire({
      icon: 'question',
      title: importacion ? 'Guardar rúbrica como borrador' : clonandoVersion ? 'Crear nueva versión completa' : 'Guardar rúbrica completa',
      text: clonandoVersion
        ? `Basada en ${versionBase.version} · el número de versión se asignará al guardar · ${carrerasDto.length} ${carrerasDto.length === 1 ? 'carrera' : 'carreras'}${vigencias.length ? ` · vigencia explícita para: ${vigencias.join(', ')}` : ' · sin establecer vigencia'}.`
        : `${datos.nombre.trim()} · versión ${datos.version.trim()} · ${carrerasDto.length} ${carrerasDto.length === 1 ? 'carrera' : 'carreras'}${vigencias.length ? ` · vigencia explícita para: ${vigencias.join(', ')}` : ' · sin establecer vigencia'}.`,
      showCancelButton: true,
      confirmButtonText: importacion ? 'Guardar borrador' : clonandoVersion ? 'Crear versión' : 'Guardar rúbrica',
      cancelButtonText: 'Volver al editor',
      reverseButtons: true,
    });
    if (!confirmacion.isConfirmed) {
      envioEnCurso.current = false;
      return;
    }

    setGuardando(true);
    try {
      const respuesta = clonandoVersion
        ? await crearVersionCompletaRubricaApi({ ...formulario, versionBase })
        : await crearRubricaCompletaApi(formulario);
      if (!respuesta || typeof respuesta.id !== 'string' || !respuesta.rubrica?.id) {
        throw new Error('No se confirmó la creación de la versión. Consulte el catálogo antes de intentarlo de nuevo.');
      }
      setTieneCambios(false);
      const pudoRecargar = await cargarContexto();
      await Swal.fire({
        icon: pudoRecargar ? 'success' : 'warning',
        title: pudoRecargar
          ? clonandoVersion ? 'Nueva versión creada' : 'Rúbrica guardada'
          : clonandoVersion ? 'Versión creada; catálogo pendiente' : 'Rúbrica guardada; catálogo pendiente',
        text: pudoRecargar
          ? `Se creó la versión ${respuesta.version} y quedó asociada a las carreras seleccionadas. La versión de origen conserva su estructura e identificadores.`
          : 'La versión se guardó, pero no se pudo actualizar la vista. Consulte el catálogo antes de volver a guardar.',
        confirmButtonText: 'Continuar',
      });
      navigate(pudoRecargar ? `/rubricas/${encodeURIComponent(respuesta.id)}` : '/rubricas');
    } catch (error) {
      if (error?.status === 409) setConflicto(true);
      await Swal.fire({
        icon: error?.status === 409 ? 'warning' : 'error',
        title: error?.status === 409 ? 'Cambió la configuración' : 'No se guardó la rúbrica',
        text: mensajeError(error),
      });
    } finally {
      setGuardando(false);
      envioEnCurso.current = false;
    }
  }

  if (!esApi) {
    return <div className="rubrica-completa-page">
      <EncabezadoPagina title={clonandoVersion ? 'Nueva versión de rúbrica' : 'Nueva rúbrica'} />
      <AlertaInstitucional tono="info" titulo={clonandoVersion ? 'Clonación no disponible' : 'Creación de rúbricas no disponible'}>
        <p>En esta vista puede consultar las rúbricas, pero no crear versiones ni asignar vigencias. Estas operaciones requieren autorización de administración académica.</p>
      </AlertaInstitucional>
      <button className="button button-outline" type="button" onClick={() => navigate('/rubricas')}><ArrowLeft size={17} /> Volver a Rúbricas</button>
    </div>;
  }

  const categoriasDisponibles = contexto?.catalogos.modalidades.length > 0 && contexto?.catalogos.periodos.length > 0 && carrerasActivas.length > 0;
  const periodosDisponibles = contexto?.catalogos.periodos ?? [];
  const periodosSelector = clonandoVersion && versionBase
    && !periodosDisponibles.some((periodo) => periodo.id === versionBase.periodoId)
    ? [...periodosDisponibles, { id: versionBase.periodoId, codigo: versionBase.periodo }]
    : periodosDisponibles;

  return <div className="rubrica-completa-page">
    <EncabezadoPagina
      title={clonandoVersion ? 'Nueva versión de rúbrica' : 'Nueva rúbrica'}
      description={clonandoVersion
        ? `Basada en la versión ${versionBase?.version ?? '…'}. La versión de origen se conserva sin cambios.`
        : undefined}
      actions={<button className="button button-outline" type="button" onClick={cancelar}><ArrowLeft size={17} /> Cancelar</button>}
    />

    {cargando && <p role="status" className="rubrica-completa-loading">Consultando modalidades, períodos, carreras y vigencias actuales…</p>}
    {errorCarga && <AlertaInstitucional tono="danger" titulo="No fue posible preparar el editor">
      <p>{errorCarga.message}</p>
      <button className="button button-outline" type="button" disabled={actualizando} onClick={() => cargarContexto()}><RefreshCw size={16} /> {actualizando ? 'Actualizando…' : 'Reintentar consulta'}</button>
    </AlertaInstitucional>}

    {contexto && !contexto.capacidades.puedeAdministrar && <AlertaInstitucional tono="warning" titulo="Creación no autorizada">
      <p>Su perfil puede consultar las rúbricas, pero no crear versiones ni asignar vigencias.</p>
    </AlertaInstitucional>}
    {conflicto && <AlertaInstitucional tono="warning" titulo="Cambió la versión base o la configuración de una carrera">
      <p>{clonandoVersion ? 'Sus cambios siguen en el editor. Para resolver el conflicto, confirme una recarga de la versión base, revisiones y vigencias; esa acción reemplazará lo editado.' : 'El editor conserva sus cambios. Actualice el contexto y revise las vigencias antes de volver a intentar.'}</p>
      <button className="button button-outline" type="button" disabled={actualizando} onClick={clonandoVersion ? recargarVersionBase : async () => { if (await cargarContexto()) setConflicto(false); }}><RefreshCw size={16} /> {actualizando ? 'Actualizando…' : clonandoVersion ? 'Recargar base y descartar cambios' : 'Actualizar carreras y vigencias'}</button>
    </AlertaInstitucional>}

    {clonandoVersion && contexto && !cargando && !versionBase && <AlertaInstitucional tono="danger" titulo="No se encontró la versión de origen">
      <p>La versión solicitada no pertenece a esta rúbrica o ya no está disponible en el catálogo. No se habilitó el guardado.</p>
      <button className="button button-outline" type="button" onClick={() => navigate('/rubricas')}><ArrowLeft size={16} /> Volver al catálogo</button>
    </AlertaInstitucional>}

    {contexto && categoriasDisponibles && (!clonandoVersion || versionBase) && <form className="rubrica-completa-form" onSubmit={guardar} noValidate>
      <section className="rubrica-completa-section" aria-labelledby="rubrica-completa-general">
        <div className="rubrica-completa-section-heading"><h2 id="rubrica-completa-general">Datos generales</h2></div>
        {puedeCrear && !clonandoVersion && <section className="rubrica-completa-importar" aria-labelledby="rubrica-importar-titulo">
        <header className="rubrica-completa-importar-cabecera">
          <h3 id="rubrica-importar-titulo">Importar desde Word o PDF</h3>
          <button type="button" className="button button-outline" onClick={descargarPlantillaWord} disabled={descargandoPlantilla}>
            {descargandoPlantilla ? 'Descargando…' : 'Descargar plantilla Word'}
          </button>
        </header>
        <p id="rubrica-importar-ayuda">Elige un .docx o un PDF con texto y tablas de indicadores y valoración. Tamaño máximo de 10 MB.</p>
        <input ref={selectorArchivoRubrica} type="file" accept=".docx,.pdf" hidden
          onChange={(evento) => setArchivoRubrica(evento.currentTarget.files?.[0] ?? null)}
          disabled={importando || guardando || actualizando} />
        {archivoRubrica && <div className="rubrica-completa-archivo">
          <span>{archivoRubrica.name}</span>
          <button type="button" className="button button-outline button-sm"
            aria-label="Quitar archivo seleccionado" title="Quitar archivo seleccionado"
            disabled={importando || guardando || actualizando} onClick={() => {
              selectorArchivoRubrica.current.value = '';
              setArchivoRubrica(null);
              accionArchivoRubrica.current?.focus();
            }}><X size={16} aria-hidden="true" /></button>
        </div>}
        <button ref={accionArchivoRubrica} type="button" className={`button button-primary rubrica-completa-archivo-accion${archivoRubrica && !importando ? ' is-ready' : ''}`}
          aria-describedby="rubrica-importar-ayuda" disabled={importando || guardando || actualizando}
          onClick={() => archivoRubrica ? importarArchivo() : selectorArchivoRubrica.current.click()}>
          {archivoRubrica ? 'Revisar archivo' : 'Elegir archivo'}
        </button>
        {importando && <p role="status">Leyendo archivo…</p>}
        {importacion && <div className="rubrica-importacion-revision">
          <p id="rubrica-importacion-revision" tabIndex={-1}><strong>{importacion.nombre}</strong> cargado. Revisa la estructura y completa los datos académicos para guardar el borrador.</p>
          {importacion.avisos.length > 0 && <ul>{importacion.avisos.map((aviso) => <li key={aviso}>{aviso}</li>)}</ul>}
        </div>}
      </section>}
        <div className="rubrica-completa-metadata">
          {clonandoVersion
            ? <div className="field"><span className="rubrica-completa-label">Modalidad</span><p>{versionBase.modalidad}</p></div>
            : <div className="field"><label htmlFor="rubrica-modalidad">Modalidad <span aria-hidden="true">*</span></label><select id="rubrica-modalidad" className="select" value={datos.modalidadId} disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === 'modalidadId')} onChange={(e) => cambiarDato('modalidadId', e.target.value)}><option value="">Seleccione una modalidad</option>{contexto.catalogos.modalidades.map((modalidad) => <option key={modalidad.id} value={modalidad.id}>{modalidad.nombre}</option>)}</select></div>}
          <div className="field"><label htmlFor="rubrica-periodo">Período académico <span aria-hidden="true">*</span></label><select id="rubrica-periodo" className="select" value={datos.periodoId} disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === 'periodoId')} onChange={(e) => cambiarDato('periodoId', e.target.value)}><option value="">Seleccione un período</option>{periodosSelector.map((periodo) => <option key={periodo.id} value={periodo.id}>{periodo.codigo}</option>)}</select></div>
          {clonandoVersion
            ? <div className="field"><span className="rubrica-completa-label">Rúbrica</span><p>{versionBase.titulo}</p></div>
            : <div className="field"><label htmlFor="rubrica-nombre">Nombre de la rúbrica <span aria-hidden="true">*</span></label><input id="rubrica-nombre" className="input" maxLength={220} value={datos.nombre} disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === 'nombre')} onChange={(e) => cambiarDato('nombre', e.target.value)} /></div>}
          {clonandoVersion
            ? <div className="field"><span className="rubrica-completa-label">Versión de origen</span><p>Basada en {versionBase.version}</p><small>El número de versión se asignará al guardar.</small></div>
            : <div className="field"><label htmlFor="rubrica-version">Versión <span aria-hidden="true">*</span></label><input id="rubrica-version" className="input" maxLength={30} value={datos.version} placeholder="Ej. 1.0" disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === 'version')} onChange={(e) => cambiarDato('version', e.target.value)} /><small>Identificador visible de esta versión.</small></div>}
        </div>

        <fieldset className="rubrica-completa-careers" disabled={!puedeCrear || guardando}>
          <legend>Carreras asociadas <span aria-hidden="true">*</span></legend>
          <p>Seleccione una o más carreras. La vigencia se decide por separado para cada una.</p>
          {importacion && <p>Las rúbricas importadas se guardan como borrador. Podrás activar la versión después de guardarla.</p>}
          {carrerasActivas.map((carrera) => {
            const seleccionada = Boolean(seleccionCarreras[carrera.id]);
            const idActual = vigenteActual(contexto.rubricas, datos.modalidadId, datos.periodoId, carrera.id);
            const versionActual = contexto.rubricas.find((version) => version.id === idActual)?.version;
            return <div className="rubrica-completa-career" key={carrera.id}>
              <label className="rubrica-completa-career-select"><input type="checkbox" checked={seleccionada} onChange={(e) => actualizarCarrera(carrera.id, e.target.checked)} /><span><strong>{carrera.codigo}</strong> · {carrera.nombre}</span></label>
              {seleccionada && !importacion && <div className="rubrica-completa-career-vigencia">
                <label><input type="checkbox" checked={seleccionCarreras[carrera.id].vigente} disabled={!datos.modalidadId || !datos.periodoId} onChange={(e) => cambiarVigencia(carrera.id, e.target.checked)} /> Establecer esta versión como vigente para esta carrera</label>
                <small>{!datos.modalidadId || !datos.periodoId
                  ? 'Para habilitar esta casilla, selecciona la modalidad y el período académico.'
                  : idActual
                    ? `Vigencia actual: versión ${versionActual ?? 'registrada'}.`
                    : 'No existe una vigencia actual para esta modalidad, período y carrera.'}</small>
              </div>}
            </div>;
          })}
        </fieldset>
      </section>


      <section className="rubrica-completa-section" aria-labelledby="rubrica-completa-esquema">
        <div className="rubrica-completa-section-heading"><h2 id="rubrica-completa-esquema">Ponderación de las etapas</h2><p>Define cómo se combinan las etapas para obtener la nota de cada evaluador. El resultado consolidado es el promedio de las notas de los miembros del tribunal.</p></div>
        <label>Escala de calificación
          <select className="input" value={datos.escalaFinal ?? 10} disabled={!puedeCrear || guardando}
            onChange={(e) => cambiarEsquema((actual) => ({ ...actual, escalaFinal: Number(e.target.value) }))}>
            {[...new Set([10, 20, 100, contexto.textos?.escalaPredeterminada, datos.escalaFinal].filter(Number.isInteger))].sort((a, b) => a - b).map((escala) => <option key={escala} value={escala}>{escala} puntos = {escala}/{escala}</option>)}
          </select>
        </label>
        <fieldset className="rubrica-esquema-modo" disabled={!puedeCrear || guardando}>
          <legend>Método de cálculo</legend>
          <label><input type="radio" name="esquema-modo" value={ESQUEMA_CALIFICACION.SUMA} checked={modoEsquema === ESQUEMA_CALIFICACION.SUMA}
            onChange={() => cambiarEsquema((actual) => cambiarModoEsquemaRubrica(actual, ESQUEMA_CALIFICACION.SUMA))} />
            <span><strong>Sumar puntos</strong><small>Suma los puntos de las etapas. Ejemplo sobre 10: escrita 5 puntos + oral 5 puntos.</small></span></label>
          <label><input type="radio" name="esquema-modo" value={ESQUEMA_CALIFICACION.PORCENTAJES} checked={modoEsquema === ESQUEMA_CALIFICACION.PORCENTAJES}
            onChange={() => cambiarEsquema((actual) => cambiarModoEsquemaRubrica(actual, ESQUEMA_CALIFICACION.PORCENTAJES))} />
            <span><strong>Porcentajes</strong><small>Los pesos deben sumar 100 %. Ejemplo: escrita y oral se califican sobre 10 y cada una pesa 50 %.</small></span></label>
        </fieldset>
        <h3>Valores por etapa</h3>
        <div className="rubrica-esquema-partes">
          {datos.etapas.map((etapa, indiceEtapa) => {
            const nombre = etapa.nombre.trim() || `Etapa ${indiceEtapa + 1}`;
            return <div className="rubrica-esquema-parte" key={etapa.claveLocal}>
              <div className="rubrica-esquema-parte-cabecera">
                <div className="field">
                  <label htmlFor={`etapa-nombre-calculo-${etapa.claveLocal}`}>{numeroRomano(indiceEtapa + 1)}. Nombre de etapa</label>
                  <input id={`etapa-nombre-calculo-${etapa.claveLocal}`} className="input" maxLength={220}
                    value={etapa.nombre} disabled={!puedeCrear || guardando}
                    aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.nombre`)}
                    onChange={(e) => cambiarEtapas(cambiarEtapaRubrica(datos.etapas, etapa.claveLocal, { nombre: e.target.value }))} />
                </div>
                <button className="button button-outline button-sm" type="button"
                  aria-label={`Eliminar etapa ${nombre}`} title="Eliminar etapa"
                  disabled={!puedeCrear || guardando} onClick={() => quitarEtapa(etapa, nombre)}>
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="field"><label htmlFor={`etapa-valor-${etapa.claveLocal}`}>Puntos máximos</label>
                <input id={`etapa-valor-${etapa.claveLocal}`} className="input" inputMode="decimal" placeholder="5.00" value={etapa.valor ?? ''} disabled={!puedeCrear || guardando}
                  aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.valor`)}
                  onChange={(e) => cambiarPonderacionEtapa(etapa.claveLocal, 'valor', e.target.value)} /></div>
              {modoEsquema === ESQUEMA_CALIFICACION.PORCENTAJES && <div className="field"><label htmlFor={`etapa-peso-${etapa.claveLocal}`}>Peso en la nota del evaluador (%)</label>
                <input id={`etapa-peso-${etapa.claveLocal}`} className="input" inputMode="decimal" placeholder="50" value={etapa.porcentaje ?? ''} disabled={!puedeCrear || guardando}
                  aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.porcentaje`)}
                  onChange={(e) => cambiarPonderacionEtapa(etapa.claveLocal, 'porcentaje', e.target.value)} /></div>}
            </div>;
          })}
        </div>
        <p className={`rubrica-esquema-resumen is-${resumenEsquema.estado}`} aria-live="polite" aria-invalid={errores.some(({ campo }) => campo === 'esquema')}>{resumenEsquema.mensaje}</p>
        <button id="agregar-etapa-rubrica" className="button button-outline" type="button"
          disabled={!puedeCrear || guardando} onClick={() => {
            cambiarEtapas(agregarEtapaRubrica(datos.etapas));
            setAnuncio('Etapa agregada. Puedes definir su valor en esta tarjeta.');
          }}><Plus size={16} /> Agregar etapa</button>
      </section>

      <section className="rubrica-completa-section" aria-labelledby="rubrica-completa-etapas">
        <div className="rubrica-completa-section-heading rubrica-completa-stages-heading"><div><h2 id="rubrica-completa-etapas">Etapas</h2><p>Los ámbitos son editables y no dependen del nombre de la etapa.</p></div></div>
        <p role="status" aria-live="polite" className="rubrica-completa-announcement">{anuncio}</p>
        {datos.etapas.map((etapa, indiceEtapa) => {
          const resumen = resumenes[indiceEtapa];
          const totalTexto = resumen.total === null ? '—' : formatearCentesimas(resumen.total);
          const nombreEtapa = etapa.nombre.trim() || `etapa ${indiceEtapa + 1}`;
          const categoriasPrevias = datos.etapas.slice(0, indiceEtapa)
            .reduce((total, anterior) => total + anterior.categorias.length, 0);
          return <div className="rubrica-completa-stage-card" key={etapa.claveLocal}>
            <details className="rubrica-completa-stage">
            <summary className="rubrica-completa-stage-summary">
              <strong>{numeroRomano(indiceEtapa + 1)}. {nombreEtapa}</strong>
              <span>{SCOPE_OPTIONS.find(({ value }) => value === etapa.alcance)?.label ?? 'Sin ámbito'}</span>
              <span>{totalTexto} puntos{pesos ? ` · ${pesos[indiceEtapa].toLocaleString('es-EC', { maximumFractionDigits: 2 })} %` : ''}</span>
              {errores.some(({ campo }) => campo.startsWith(`etapas.${indiceEtapa}.`)) && <strong>Revisar campos</strong>}
            </summary>
            <header className="rubrica-completa-stage-heading">
              <span className="rubrica-stage-number" aria-hidden="true">{numeroRomano(indiceEtapa + 1)}</span>
              <div className="rubrica-completa-stage-fields">
                <div className="field"><label htmlFor={`etapa-nombre-${etapa.claveLocal}`}>Nombre de etapa <span aria-hidden="true">*</span></label><input id={`etapa-nombre-${etapa.claveLocal}`} className="input" maxLength={220} value={etapa.nombre} disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.nombre`)} onChange={(e) => cambiarEtapas(cambiarEtapaRubrica(datos.etapas, etapa.claveLocal, { nombre: e.target.value }))} /></div>
                <div className="field"><label htmlFor={`etapa-alcance-${etapa.claveLocal}`}>Ámbito de evaluación <span aria-hidden="true">*</span></label><select id={`etapa-alcance-${etapa.claveLocal}`} className="select" value={etapa.alcance} disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.alcance`)} onChange={(e) => cambiarEtapas(cambiarEtapaRubrica(datos.etapas, etapa.claveLocal, { alcance: e.target.value }))}><option value="">Seleccione un ámbito</option>{SCOPE_OPTIONS.map((opcion) => <option key={opcion.value} value={opcion.value}>{opcion.label}</option>)}</select></div>
              </div>
              <div className={`rubrica-completa-total is-${resumen.estado}`} aria-live="polite" aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.total`)}><span>Total de etapa</span><strong>{totalTexto} <small>{resumen.declarado ? `/ ${formatearCentesimas(resumen.declarado)}` : 'puntos'}</small></strong><small>{resumen.mensaje}</small></div>

            </header>

            <div className="rubrica-completa-categories">
              {etapa.categorias.map((categoria, indiceCategoria) => {
                const subtotal = subtotalCategoriaCompleta(categoria);
                const subtotalTexto = subtotal === null ? '—' : formatearCentesimas(subtotal);
                const nombreCategoria = categoria.nombre.trim() || `categoría ${indiceCategoria + 1}`;
                return <section className="rubrica-completa-category" key={categoria.claveLocal} aria-label={`${nombreEtapa}, ${nombreCategoria}`}>
                  <header className="rubrica-completa-category-heading">
                    <div className="field"><label htmlFor={`categoria-${categoria.claveLocal}`}>{letraCategoria(categoriasPrevias + indiceCategoria)}. Categoría <span aria-hidden="true">*</span></label><input id={`categoria-${categoria.claveLocal}`} className="input" maxLength={240} value={categoria.nombre} disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.categorias.${indiceCategoria}.nombre`)} onChange={(e) => cambiarEtapas(cambiarCategoriaRubrica(datos.etapas, etapa.claveLocal, categoria.claveLocal, { nombre: e.target.value }))} /></div>
                    <strong className="rubrica-completa-subtotal">Subtotal: {subtotalTexto} pts</strong>
                    <BotonesOrden etiqueta={nombreCategoria} indice={indiceCategoria} longitud={etapa.categorias.length} bloqueado={!puedeCrear || guardando}
                      mover={(direccion) => {
                        const categorias = moverElementoRubrica(etapa.categorias, indiceCategoria, direccion);
                        cambiarEtapas(cambiarEtapaRubrica(datos.etapas, etapa.claveLocal, { categorias }));
                      }}
                      eliminar={() => eliminarConConfirmacion(nombreCategoria, 'Se retirarán sus indicadores y ponderaciones.', () => cambiarEtapas(eliminarCategoriaRubrica(datos.etapas, etapa.claveLocal, categoria.claveLocal)), `agregar-categoria-${etapa.claveLocal}`)} />
                  </header>
                  <div className="rubrica-completa-table-wrap">
                    <table className="rubrica-completa-table"><thead><tr><th scope="col">Indicador</th><th scope="col">Ponderación</th><th scope="col"><span className="sr-only">Acciones</span></th></tr></thead><tbody>
                      {categoria.indicadores.map((indicador, indiceIndicador) => <tr key={indicador.claveLocal}>
                        <th scope="row"><div className="rubrica-completa-indicador"><span aria-hidden="true">{indiceIndicador + 1}.</span><label className="sr-only" htmlFor={`indicador-${indicador.claveLocal}`}>Descripción del indicador {indiceIndicador + 1} de {nombreCategoria}</label><input id={`indicador-${indicador.claveLocal}`} className="input" value={indicador.descripcion} placeholder="Describa el criterio de evaluación" disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.categorias.${indiceCategoria}.indicadores.${indiceIndicador}.descripcion`)} onChange={(e) => cambiarEtapas(cambiarIndicadorRubrica(datos.etapas, etapa.claveLocal, categoria.claveLocal, indicador.claveLocal, { descripcion: e.target.value }))} /></div></th>
                        <td><label className="sr-only" htmlFor={`ponderacion-${indicador.claveLocal}`}>Ponderación del indicador {indiceIndicador + 1}</label><input id={`ponderacion-${indicador.claveLocal}`} className="input rubrica-completa-weight" type="text" inputMode="decimal" value={indicador.calificacionMaxima} placeholder="0.00" disabled={!puedeCrear || guardando} aria-invalid={errores.some(({ campo }) => campo === `etapas.${indiceEtapa}.categorias.${indiceCategoria}.indicadores.${indiceIndicador}.calificacionMaxima`)} onChange={(e) => {
                          const calificacionMaxima = ponderacionEscrita(e.target.value, 99.99);
                          if (calificacionMaxima !== null) cambiarEtapas(cambiarIndicadorRubrica(
                            datos.etapas, etapa.claveLocal, categoria.claveLocal, indicador.claveLocal, { calificacionMaxima },
                          ));
                        }} /></td>
                        <td><BotonesOrden etiqueta={`indicador ${indiceIndicador + 1}`} indice={indiceIndicador} longitud={categoria.indicadores.length} bloqueado={!puedeCrear || guardando}
                          mover={(direccion) => {
                            const indicadores = moverElementoRubrica(categoria.indicadores, indiceIndicador, direccion);
                            cambiarEtapas(cambiarCategoriaRubrica(datos.etapas, etapa.claveLocal, categoria.claveLocal, { indicadores }));
                          }}
                          eliminar={() => eliminarConConfirmacion(`indicador ${indiceIndicador + 1}`, 'Se retirarán su descripción y ponderación.', () => cambiarEtapas(eliminarIndicadorRubrica(datos.etapas, etapa.claveLocal, categoria.claveLocal, indicador.claveLocal)), `agregar-indicador-${categoria.claveLocal}`)} /></td>
                      </tr>)}
                    </tbody></table>
                  </div>
                  <footer className="rubrica-completa-category-footer"><button id={`agregar-indicador-${categoria.claveLocal}`} className="button button-outline button-sm" type="button" disabled={!puedeCrear || guardando} onClick={() => { const etapas = agregarIndicadorRubrica(datos.etapas, etapa.claveLocal, categoria.claveLocal); cambiarEtapas(etapas); const nuevo = etapas.find(({ claveLocal }) => claveLocal === etapa.claveLocal).categorias.find(({ claveLocal }) => claveLocal === categoria.claveLocal).indicadores.at(-1); requestAnimationFrame(() => document.getElementById(`indicador-${nuevo.claveLocal}`)?.focus()); }}><Plus size={15} /> Agregar indicador</button><span>{categoria.indicadores.length} {categoria.indicadores.length === 1 ? 'indicador' : 'indicadores'}</span></footer>
                </section>;
              })}
              <button id={`agregar-categoria-${etapa.claveLocal}`} className="button button-outline button-sm" type="button" disabled={!puedeCrear || guardando} onClick={() => { const etapas = agregarCategoriaRubrica(datos.etapas, etapa.claveLocal); cambiarEtapas(etapas); const nueva = etapas.find(({ claveLocal }) => claveLocal === etapa.claveLocal).categorias.at(-1); requestAnimationFrame(() => document.getElementById(`categoria-${nueva.claveLocal}`)?.focus()); }}><Plus size={15} /> Agregar categoría a {nombreEtapa}</button>
            </div>
            </details>
              <BotonesOrden etiqueta={nombreEtapa} indice={indiceEtapa} longitud={datos.etapas.length} bloqueado={!puedeCrear || guardando}
                mover={(direccion) => { cambiarEtapas(moverElementoRubrica(datos.etapas, indiceEtapa, direccion)); setAnuncio(`La etapa ${nombreEtapa} fue reordenada.`); }}
                eliminar={() => quitarEtapa(etapa, nombreEtapa)} />
          </div>;
        })}
      </section>

      <section className="rubrica-completa-section" aria-labelledby="rubrica-completa-resumen">
        <div className="rubrica-completa-section-heading"><h2 id="rubrica-completa-resumen">Resumen de ponderaciones</h2></div>
        <div className="rubrica-completa-summary" role="list">
          {datos.etapas.map((etapa, indice) => {
            const resumen = resumenes[indice];
            return <div className={`rubrica-completa-summary-row is-${resumen.estado}`} role="listitem" key={etapa.claveLocal}><strong>{numeroRomano(indice + 1)}. {etapa.nombre.trim() || `Etapa ${indice + 1}`}</strong><span>{resumen.total === null ? '—' : `${formatearCentesimas(resumen.total)} puntos`}</span><small>{resumen.mensaje}</small></div>;
          })}
        </div>
        {datos.etapas.length > 0 && <p className="rubrica-completa-nota-final">
          La nota final se expresa sobre {datos.escalaFinal ?? 10} y cada etapa pesa {modoEsquema === ESQUEMA_CALIFICACION.PORCENTAJES ? 'el porcentaje indicado' : 'según lo que vale'}
          {pesos ? <>: {datos.etapas.map((etapa, indice) => `${etapa.nombre.trim() || `Etapa ${indice + 1}`} ${pesos[indice].toLocaleString('es-EC', { maximumFractionDigits: 2 })} %`).join(' · ')}.</> : '.'}
        </p>}
        <p className="rubrica-completa-nota-final">
          <strong>Vigencia</strong>{' '}
          {carrerasElegidas.filter(({ id }) => seleccionCarreras[id]?.vigente).map(({ nombre }) => nombre).join(', ') || 'Sin vigencia seleccionada'}
        </p>
        {errores.length > 0 && <div className="rubrica-completa-errors" role="alert" aria-labelledby="rubrica-completa-errors-title"><h3 id="rubrica-completa-errors-title" tabIndex={-1}>Revise estos campos antes de guardar</h3><ul>{errores.map((error, indice) => <li key={`${error.campo}-${indice}`}>{error.mensaje}</li>)}</ul></div>}
      </section>

      <footer className="rubrica-completa-footer">
        {conflicto && <span role="status">Los cambios escritos se conservan; actualice el contexto antes de reintentar.</span>}
        {mostrarSubir && <button className="button button-outline rubrica-completa-subir" type="button"
          onClick={() => desplazarHasta(0)}><ArrowUp size={17} /> Subir</button>}
        <button className="button button-outline" type="button" disabled={guardando} onClick={cancelar}>Cancelar</button>
        {puedeCrear && <BotonPdf etiqueta="Vista previa PDF (abre en otra pestaña)"
          disabled={guardando || importando}
          obtenerPdf={() => obtenerPdfVistaPreviaRubrica(datos,
            datos.subtituloModalidad?.trim().replace(/^modalidad\s+/i, '') || versionBase?.modalidad
            || contexto.catalogos.modalidades.find(({ id }) => id === datos.modalidadId)?.nombre || '')}>
          <Eye size={17} /> Vista previa
        </BotonPdf>}
        {puedeCrear && <button className="button button-primary" type="submit" disabled={guardando || importando || actualizando || conflicto || (clonandoVersion && !versionBase)}><Save size={17} /> {guardando ? 'Guardando…' : importacion ? 'Guardar borrador' : clonandoVersion ? 'Crear nueva versión' : 'Guardar rúbrica'}</button>}
      </footer>
    </form>}

    {contexto && !categoriasDisponibles && <AlertaInstitucional tono="warning" titulo="Faltan datos maestros activos">
      <p>Para crear una rúbrica se necesita al menos una modalidad, un período y una carrera activos. No se agregarán registros de catálogo automáticamente.</p>
    </AlertaInstitucional>}

    {esApi && !contexto && !cargando && !errorCarga && <AlertaInstitucional tono="danger" titulo="No fue posible preparar el editor"><p>No se recibió el contexto de creación.</p></AlertaInstitucional>}
  </div>;
}
