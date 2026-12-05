import { API_BASE_URL } from '../../infrastructure/config/rubricas';
import { cabeceraSesionDemo } from './sesionDemo';
import { esUuidPostgres } from '../../infrastructure/repositories/uuidPostgres';
import {
  adaptarCatalogosRubricaApi,
  adaptarListadoRubricasApi,
  adaptarRubricaApi,
} from '../../infrastructure/repositories/rubricasApi';
import {
  mapearActivarVersionRubricaDto,
  mapearActualizarVersionRubricaDto,
  mapearClonarVersionRubrica,
  mapearCrearRubricaCompletaDto,
  mapearCrearRubricaDto,
  mapearCrearVersionCompletaRubrica,
  mapearCrearVersionRubricaDto,
  mapearRetirarVersionRubricaDto,
} from '../../infrastructure/repositories/rubricasEscritura';
import { getJsonApi, postJsonApi, putJsonApi } from './clienteHttp';

export async function obtenerPlantillaRubricaWord() {
  const respuesta = await fetch(`${API_BASE_URL}/rubricas/plantilla-word`, {
    credentials: 'omit', headers: cabeceraSesionDemo(),
  });
  if (!respuesta.ok || !respuesta.headers.get('content-type')?.includes('wordprocessingml.document')) {
    throw new Error('No se pudo descargar la plantilla oficial de rúbrica.');
  }
  return respuesta.blob();
}

export function consultarTextosCalificacion({ signal } = {}) {
  return getJsonApi('/rubricas/textos-calificacion', { signal });
}

export function guardarTextosCalificacion(textos) {
  return postJsonApi('/configuracion-general/textos-calificacion', textos);
}

export async function cargarDefinicionesRubricasApi({ solicitarJson = getJsonApi } = {}) {
  return adaptarListadoRubricasApi(await solicitarJson('/rubricas'));
}

export async function cargarRubricasApi({ signal, solicitarJson = getJsonApi } = {}) {
  const listado = adaptarListadoRubricasApi(await solicitarJson('/rubricas', { signal }));
  const versionesPorRubrica = await Promise.all(listado.map((rubrica) => (
    solicitarJson(`/rubricas/${encodeURIComponent(rubrica.id)}/versiones`, { signal })
  )));
  return listado.flatMap((rubrica, indice) => adaptarRubricaApi(rubrica, versionesPorRubrica[indice]));
}

export async function cargarCatalogosRubricasApi({ signal, solicitarJson = getJsonApi } = {}) {
  return adaptarCatalogosRubricaApi(await solicitarJson('/rubricas/catalogos', { signal }));
}

export async function cargarCapacidadesRubricasApi({ signal, solicitarJson = getJsonApi } = {}) {
  const capacidades = await solicitarJson('/rubricas/capacidades', { signal });
  if (!capacidades || typeof capacidades !== 'object' || Array.isArray(capacidades)
    || typeof capacidades.puedeAdministrar !== 'boolean') {
    throw new Error('No fue posible consultar los permisos de administración de rúbricas.');
  }
  return capacidades;
}

export function crearRubricaApi(datos, { solicitarJson = postJsonApi } = {}) {
  return solicitarJson('/rubricas', mapearCrearRubricaDto(datos));
}

export function crearRubricaCompletaApi(datos, { solicitarJson = postJsonApi } = {}) {
  return solicitarJson('/rubricas/completas', mapearCrearRubricaCompletaDto(datos));
}

export function crearVersionCompletaRubricaApi(datos, { solicitarJson = postJsonApi } = {}) {
  const { rubricaId, dto } = mapearCrearVersionCompletaRubrica(datos);
  return solicitarJson(`/rubricas/${encodeURIComponent(rubricaId)}/versiones/completas`, dto);
}

export function crearVersionRubricaApi(rubricaId, datos, { solicitarJson = postJsonApi } = {}) {
  if (typeof rubricaId !== 'string' || !esUuidPostgres(rubricaId)) {
    throw new TypeError('rubricaId debe ser un UUID válido.');
  }
  return solicitarJson(`/rubricas/${encodeURIComponent(rubricaId)}/versiones`, mapearCrearVersionRubricaDto(datos));
}

export function clonarVersionRubricaApi(datos, { solicitarJson = postJsonApi } = {}) {
  const { rubricaId, dto } = mapearClonarVersionRubrica(datos);
  return solicitarJson(`/rubricas/${encodeURIComponent(rubricaId)}/versiones`, dto);
}

export function actualizarVersionRubricaApi(version, { solicitarJson = putJsonApi } = {}) {
  const dto = mapearActualizarVersionRubricaDto(version);
  return solicitarJson(`/versiones-rubrica/${encodeURIComponent(version.id)}`, dto);
}

/** Retira una versión activa de futuros usos; los trabajos que ya la usan la conservan. */
export function retirarVersionRubricaApi(version, { solicitarJson = postJsonApi } = {}) {
  const dto = mapearRetirarVersionRubricaDto(version);
  return solicitarJson(`/versiones-rubrica/${encodeURIComponent(version.id)}/retirar`, dto);
}

export function activarVersionRubricaApi(version, { solicitarJson = postJsonApi } = {}) {
  const dto = mapearActivarVersionRubricaDto(version);
  return solicitarJson(`/versiones-rubrica/${encodeURIComponent(version.id)}/activar`, dto);
}
