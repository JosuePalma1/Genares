import { centesimasPonderacion, formatearCentesimas, ESQUEMA_CALIFICACION } from '../../domain/creacionRubricaCompleta';
import { crearClienteHttp, ErrorApiHttp, ErrorRespuestaApi } from './clienteHttp';
import { API_BASE_URL } from '../../infrastructure/config/rubricas';
import { FUENTE_EVALUACIONES } from '../../infrastructure/config/evaluaciones';
import { esEstadoRegistroValido, esRegistroVisible } from '../../domain/estadoRegistro';
import { cabeceraSesionDemo } from './sesionDemo';
import { nombreDeDisposition } from '../../infrastructure/dispositivo/pdfNativo';

export const DOCUMENTOS_API_HABILITADA = FUENTE_EVALUACIONES === 'api';
const cliente = crearClienteHttp({
  habilitado: DOCUMENTOS_API_HABILITADA,
  escriturasHabilitadas: true,
});
export async function consultarDocumentos(ruta, signal) {
  const respuesta = await cliente.getJson(`/documentos${ruta}`, { signal });
  if (ruta.split('?')[0] === '/actas') {
    if (!Array.isArray(respuesta) || !respuesta.every(esEstadoRegistroValido)) throw new ErrorRespuestaApi();
    return respuesta.filter(esRegistroVisible);
  }
  return respuesta;
}

const entero = (valor, minimo) => Number.isInteger(valor) && valor >= minimo;
const esObjeto = (valor) => valor !== null && typeof valor === 'object' && !Array.isArray(valor);

function validarPaginacion(paginacion) {
  if (!esObjeto(paginacion)) throw new ErrorRespuestaApi();
  const { pagina, limite, total, paginas } = paginacion;
  if (!entero(pagina, 1) || !entero(limite, 1) || !entero(total, 0) || !entero(paginas, 1)) throw new ErrorRespuestaApi();
  return { pagina, limite, total, paginas };
}

/** Ruta de una página de actas; omite filtros vacíos. */
export function rutaPaginaActas({ pagina = 1, limite = 25, estudiante, carrera, periodo } = {}) {
  const parametros = new URLSearchParams({ limite: String(limite), pagina: String(pagina) });
  for (const [clave, valor] of Object.entries({ estudiante, carrera, periodo })) {
    if (typeof valor === 'string' && valor.trim()) parametros.set(clave, valor.trim());
  }
  return `/actas?${parametros}`;
}

/** Una página de actas archivadas; si la pedida ya no existe se devuelve la última. */
export async function listarPaginaActasApi(filtros = {}, { signal, getJson = cliente.getJson } = {}) {
  const pedir = async (consulta) => {
    const respuesta = await getJson(`/documentos${rutaPaginaActas(consulta)}`, { signal });
    if (!esObjeto(respuesta) || !Array.isArray(respuesta.elementos) || !respuesta.elementos.every(esEstadoRegistroValido)) {
      throw new ErrorRespuestaApi();
    }
    return { elementos: respuesta.elementos.filter(esRegistroVisible), paginacion: validarPaginacion(respuesta.paginacion) };
  };
  const resultado = await pedir(filtros);
  const { pagina, paginas, total } = resultado.paginacion;
  return total > 0 && pagina > paginas ? pedir({ ...filtros, pagina: paginas }) : resultado;
}

/** Trabajos para el selector de Documentos, filtrados por periodo (`ACTIVO`, `TODOS` o un código). */
export async function listarTrabajosDocumentosApi(periodo = 'ACTIVO', { signal, getJson = cliente.getJson } = {}) {
  const respuesta = await getJson(`/documentos/trabajos?${new URLSearchParams({ periodo })}`, { signal });
  if (!esObjeto(respuesta) || !Array.isArray(respuesta.elementos) || typeof respuesta.periodo !== 'string'
    || !Array.isArray(respuesta.periodos)
    || !respuesta.periodos.every((p) => esObjeto(p) && typeof p.codigo === 'string' && typeof p.activo === 'boolean')) {
    throw new ErrorRespuestaApi();
  }
  return respuesta;
}

export const guardarDocumento = (ruta, body) => cliente.postJson(`/documentos${ruta}`, body);
export const actualizarConfiguracionDocumental = (ruta, body) => cliente.putJson(`/documentos${ruta}`, body);
/** El PDF como File con el nombre que propone el servidor; la APK lo guarda con ese nombre. */
export async function pdfConNombre(respuesta, porDefecto = 'documento.pdf') {
  const blob = await respuesta.blob();
  return new File([blob], nombreDeDisposition(respuesta.headers.get('content-disposition'), porDefecto), { type: 'application/pdf' });
}

async function pedirPdf(url, signal, opciones = {}) {
  const respuesta = await fetch(url, {
    signal,
    credentials: 'omit',
    cache: 'no-store',
    ...opciones,
    headers: { Accept: 'application/pdf', ...cabeceraSesionDemo(), ...opciones.headers },
  });
  if (!respuesta.ok) throw new ErrorApiHttp(respuesta.status);
  if (!respuesta.headers.get('content-type')?.includes('application/pdf')) throw new Error('El servidor no devolvió un documento PDF.');
  return pdfConNombre(respuesta);
}

/** Dirección directa de un PDF de documentos, para abrirlo en el visor del navegador. */
export const urlPdfDocumento = (ruta) => `${API_BASE_URL}/documentos${ruta}`;

export async function obtenerPdfDocumento(ruta, signal) {
  if (!DOCUMENTOS_API_HABILITADA) throw new Error('La consulta de evaluaciones no está disponible actualmente.');
  return pedirPdf(urlPdfDocumento(ruta), signal);
}

/** Vista previa en blanco de una versión de rúbrica (sin estudiante ni notas). */
export function obtenerPdfVersionRubrica(versionId, signal) {
  return pedirPdf(`${API_BASE_URL}/versiones-rubrica/${encodeURIComponent(versionId)}/pdf`, signal);
}

export function obtenerPdfVistaPreviaRubrica(datos, modalidad) {
  const decimal = (entrada) => {
    const valor = centesimasPonderacion(String(entrada ?? '').trim().replace(',', '.'));
    return valor === null || valor > 99999n ? '' : formatearCentesimas(valor);
  };
  const etapas = datos.etapas.map((etapa) => ({
    nombre: etapa.nombre,
    alcance: etapa.alcance || undefined,
    tituloPresentacion: etapa.tituloPresentacion,
    etiquetaParte: etapa.etiquetaParte,
    porcentaje: datos.esquema?.modo === ESQUEMA_CALIFICACION.PORCENTAJES
      ? decimal(etapa.porcentaje) || undefined : undefined,
    categorias: etapa.categorias.map((categoria) => ({
      nombre: categoria.nombre,
      indicadores: categoria.indicadores.map((indicador) => ({
        descripcion: indicador.descripcion,
        valor: decimal(indicador.calificacionMaxima),
      })),
    })),
  }));
  return pedirPdf(`${API_BASE_URL}/rubricas/vista-previa/pdf`, undefined, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Genares-Write-Intent': 'local-development' },
    body: JSON.stringify({ etapas, modalidad, encabezadoInstitucional: datos.encabezadoInstitucional, escalaFinal: datos.escalaFinal ?? 10 }),
  });
}

export function obtenerPdfDisenoRubrica(diseno) {
  return pedirPdf(`${API_BASE_URL}/configuracion-general/disenos-rubrica/vista-previa`, undefined, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Genares-Write-Intent': 'local-development' },
    body: JSON.stringify(diseno),
  });
}
