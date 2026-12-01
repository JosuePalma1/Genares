import { API_BASE_URL } from '../../infrastructure/config/rubricas';
import {
  FUENTE_PROGRAMACIONES,
} from '../../infrastructure/config/programaciones';
import { ErrorRespuestaApi, crearClienteHttp } from './clienteHttp';

import { esUuidPostgres } from '../../infrastructure/repositories/uuidPostgres';
import { esEstadoRegistroValido, esRegistroVisible } from '../../domain/estadoRegistro';
const ESTADOS = new Set(['PROGRAMADA', 'EN_SUSTENTACION', 'FINALIZADA', 'COMPLETADA', 'CANCELADA']);
const ESTADOS_CRONOGRAMA = new Set(['PROGRAMADA', 'EN_CURSO_O_PENDIENTE', 'FINALIZADA', 'CANCELADA']);
const RUTA = '/programaciones-sustentacion';
const FILAS_CONFIRMACION_POR_SOLICITUD = 50;

function esObjeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

function exigir(condicion) {
  if (!condicion) throw new ErrorRespuestaApi();
}

function validarPersona(persona) {
  exigir(esObjeto(persona)
    && esUuidPostgres(persona.id ?? '')
    && typeof persona.nombres === 'string'
    && typeof persona.apellidos === 'string');
  return persona;
}

function validarListas(carrera, periodo) {
  exigir(esObjeto(carrera) && esUuidPostgres(carrera.id ?? '')
    && typeof carrera.codigo === 'string' && typeof carrera.nombre === 'string');
  exigir(esObjeto(periodo) && esUuidPostgres(periodo.id ?? '') && typeof periodo.codigo === 'string');
}

export function adaptarProgramacionApi(valor) {
  exigir(esEstadoRegistroValido(valor) && esRegistroVisible(valor));
  exigir(esObjeto(valor)
    && esUuidPostgres(valor.id ?? '')
    && esUuidPostgres(valor.idTrabajo ?? '')
    && /^\d{4}-\d{2}-\d{2}$/.test(valor.fechaProgramada ?? '')
    && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(valor.horaProgramada ?? '')
    && typeof valor.sala === 'string' && valor.sala.trim().length > 0
    && ESTADOS.has(valor.estado)
    && esObjeto(valor.trabajo) && valor.trabajo.id === valor.idTrabajo
    && typeof valor.trabajo.codigo === 'string' && typeof valor.trabajo.titulo === 'string'
    && Array.isArray(valor.estudiantes) && Array.isArray(valor.tribunal));
  validarListas(valor.carrera, valor.periodo);
  valor.estudiantes.forEach(validarPersona);
  valor.tribunal.forEach((miembro) => {
    validarPersona(miembro);
    exigir(Number.isInteger(miembro.posicion) && miembro.posicion >= 1);
  });
  const duracionEstimadaMinutos = valor.duracionEstimadaMinutos ?? 60;
  exigir(Number.isInteger(duracionEstimadaMinutos) && duracionEstimadaMinutos >= 1 && duracionEstimadaMinutos <= 240);
  exigir(valor.inicioRealEn == null || typeof valor.inicioRealEn === 'string');
  exigir(valor.finalizacionRealEn == null || typeof valor.finalizacionRealEn === 'string');
  exigir(valor.estadoCronograma == null || ESTADOS_CRONOGRAMA.has(valor.estadoCronograma));
  return {
    ...valor,
    estado: valor.estado === 'COMPLETADA' ? 'FINALIZADA' : valor.estado,
    duracionEstimadaMinutos,
    inicioRealEn: valor.inicioRealEn ?? null,
    finalizacionRealEn: valor.finalizacionRealEn ?? null,
  };
}

function adaptarTrabajoDisponible(valor) {
  exigir(esEstadoRegistroValido(valor) && esRegistroVisible(valor));
  exigir(esObjeto(valor)
    && esUuidPostgres(valor.idTrabajo ?? '')
    && esObjeto(valor.trabajo) && valor.trabajo.id === valor.idTrabajo
    && typeof valor.trabajo.codigo === 'string' && typeof valor.trabajo.titulo === 'string'
    && Array.isArray(valor.estudiantes) && Array.isArray(valor.tribunal));
  validarListas(valor.carrera, valor.periodo);
  valor.estudiantes.forEach(validarPersona);
  valor.tribunal.forEach((miembro) => {
    validarPersona(miembro);
    exigir(Number.isInteger(miembro.posicion) && miembro.posicion >= 1);
  });
  // RN-28: estudiantes que aún pueden entrar en una sesión nueva. Sin el dato, todos (respuesta anterior).
  const estudiantesPendientes = valor.estudiantesPendientes ?? valor.estudiantes;
  exigir(Array.isArray(estudiantesPendientes) && estudiantesPendientes.length > 0
    && estudiantesPendientes.every((pendiente) => valor.estudiantes.some(({ id }) => id === pendiente?.id)));
  return { ...valor, estudiantesPendientes };
}

function adaptarCatalogos(valor) {
  exigir(esObjeto(valor) && Array.isArray(valor.carreras) && Array.isArray(valor.periodos));
  valor.carreras.forEach((carrera) => exigir(esObjeto(carrera)
    && esUuidPostgres(carrera.id ?? '') && typeof carrera.codigo === 'string' && typeof carrera.nombre === 'string'));
  valor.periodos.forEach((periodo) => exigir(esObjeto(periodo)
    && esUuidPostgres(periodo.id ?? '') && typeof periodo.codigo === 'string'
    && (periodo.activo === undefined || typeof periodo.activo === 'boolean')));
  return valor;
}

export function adaptarListadoProgramacionesApi(respuesta) {
  exigir(esObjeto(respuesta) && Array.isArray(respuesta.elementos));
  const filtros = adaptarCatalogos(respuesta.filtros);
  exigir(respuesta.elementos.every(esEstadoRegistroValido));
  return { elementos: respuesta.elementos.filter(esRegistroVisible).map(adaptarProgramacionApi), filtros };
}

const entero = (valor, minimo) => Number.isInteger(valor) && valor >= minimo;

/** Página del cronograma: incluye la paginación y el periodo que aplicó el servidor (null = todos). */
export function adaptarPaginaProgramacionesApi(respuesta) {
  const listado = adaptarListadoProgramacionesApi(respuesta);
  exigir(esObjeto(respuesta.paginacion)
    && (respuesta.periodoAplicado === null || esUuidPostgres(respuesta.periodoAplicado ?? '')));
  const { pagina, limite, total, paginas } = respuesta.paginacion;
  exigir(entero(pagina, 1) && entero(limite, 1) && entero(total, 0) && entero(paginas, 1));
  return { ...listado, paginacion: { pagina, limite, total, paginas }, periodoAplicado: respuesta.periodoAplicado };
}

export function adaptarTrabajosDisponiblesApi(respuesta) {
  exigir(esObjeto(respuesta) && Array.isArray(respuesta.elementos));
  const filtros = adaptarCatalogos(respuesta.filtros);
  exigir(respuesta.elementos.every(esEstadoRegistroValido));
  return { elementos: respuesta.elementos.filter(esRegistroVisible).map(adaptarTrabajoDisponible), filtros };
}

export function adaptarCapacidadesProgramacionesApi(respuesta) {
  exigir(esObjeto(respuesta) && typeof respuesta.puedeAdministrar === 'boolean');
  return respuesta;
}

export function mapearCrearProgramacion(datos) {
  exigir(esObjeto(datos)
    && esUuidPostgres(datos.idTrabajo ?? '')
    && typeof datos.fechaProgramada === 'string'
    && typeof datos.horaProgramada === 'string'
    && typeof datos.sala === 'string'
    && (datos.duracionEstimadaMinutos === undefined
      || (Number.isInteger(datos.duracionEstimadaMinutos)
        && datos.duracionEstimadaMinutos >= 1 && datos.duracionEstimadaMinutos <= 240))
    && (datos.idEstudiantes === undefined
      || (Array.isArray(datos.idEstudiantes) && datos.idEstudiantes.length > 0
        && new Set(datos.idEstudiantes).size === datos.idEstudiantes.length
        && datos.idEstudiantes.every((id) => esUuidPostgres(id ?? '')))));
  return {
    idTrabajo: datos.idTrabajo,
    fechaProgramada: datos.fechaProgramada,
    horaProgramada: datos.horaProgramada,
    sala: datos.sala.trim(),
    ...(datos.confirmarAdvertencia ? { confirmarAdvertencia: true } : {}),
    ...(datos.motivoExcepcion ? { motivoExcepcion: datos.motivoExcepcion.trim() } : {}),
    ...(datos.duracionEstimadaMinutos === undefined ? {} : { duracionEstimadaMinutos: datos.duracionEstimadaMinutos }),
    ...(datos.idEstudiantes === undefined ? {} : { idEstudiantes: [...datos.idEstudiantes] }),
  };
}

export function mapearActualizacionProgramacion(datos) {
  exigir(esObjeto(datos)
    && esUuidPostgres(datos.id ?? '')
    && typeof datos.fechaProgramada === 'string'
    && typeof datos.horaProgramada === 'string'
    && typeof datos.sala === 'string'
    && (datos.duracionEstimadaMinutos === undefined
      || (Number.isInteger(datos.duracionEstimadaMinutos)
        && datos.duracionEstimadaMinutos >= 1 && datos.duracionEstimadaMinutos <= 240))
    // RN-27: toda reprogramación declara su motivo.
    && typeof datos.motivo === 'string' && datos.motivo.trim().length > 0 && datos.motivo.trim().length <= 500);
  return {
    id: datos.id,
    dto: {
      fechaProgramada: datos.fechaProgramada,
      horaProgramada: datos.horaProgramada,
      sala: datos.sala.trim(),
      ...(datos.duracionEstimadaMinutos === undefined ? {} : { duracionEstimadaMinutos: datos.duracionEstimadaMinutos }),
      motivo: datos.motivo.trim(),
    },
  };
}

export function crearQueryProgramacion(filtros = {}) {
  const parametros = new URLSearchParams();
  for (const campo of ['carreraId', 'periodoId', 'estado', 'buscar', 'limite', 'pagina', 'desde', 'hasta', 'orden']) {
    const valor = typeof filtros[campo] === 'number' ? String(filtros[campo]) : filtros[campo];
    if (typeof valor === 'string' && valor.trim()) parametros.set(campo, valor.trim());
  }
  const consulta = parametros.toString();
  return consulta ? `?${consulta}` : '';
}

export function crearServicioProgramacionesApi(cliente) {
  return {
    async capacidades(options) {
      return adaptarCapacidadesProgramacionesApi(await cliente.getJson(`${RUTA}/capacidades`, options));
    },
    async listar(filtros, options) {
      return adaptarListadoProgramacionesApi(await cliente.getJson(`${RUTA}${crearQueryProgramacion(filtros)}`, options));
    },
    /** Una página; si la pedida ya no existe se devuelve la última. */
    async listarPagina(filtros = {}, options) {
      const pedir = async (consulta) => adaptarPaginaProgramacionesApi(
        await cliente.getJson(`${RUTA}${crearQueryProgramacion(consulta)}`, options));
      const resultado = await pedir({ limite: 25, pagina: 1, ...filtros });
      const { pagina, paginas, total } = resultado.paginacion;
      return total > 0 && pagina > paginas ? pedir({ limite: 25, ...filtros, pagina: paginas }) : resultado;
    },
    async trabajosDisponibles(filtros, options) {
      return adaptarTrabajosDisponiblesApi(await cliente.getJson(`${RUTA}/trabajos-disponibles${crearQueryProgramacion(filtros)}`, options));
    },
    async consultarDisponibilidadSala({ fechaProgramada, horaProgramada, sala, duracionEstimadaMinutos, idProgramacion, idTrabajo }, options) {
      const respuesta = await cliente.postJson(`${RUTA}/disponibilidad-sala`, {
        fechaProgramada,
        horaProgramada,
        sala: sala.trim(),
        duracionEstimadaMinutos,
        ...(idProgramacion ? { idProgramacion } : {}),
        ...(!idProgramacion && idTrabajo ? { idTrabajo } : {}),
      }, options);
      exigir(typeof respuesta.disponible === 'boolean');
      return respuesta;
    },
    async obtener(id, options) {
      return adaptarProgramacionApi(await cliente.getJson(`${RUTA}/${encodeURIComponent(id)}`, options));
    },
    async impresion(filtros, options) {
      const respuesta = await cliente.getJson(`${RUTA}/impresion${crearQueryProgramacion(filtros)}`, options);
      exigir(esObjeto(respuesta) && typeof respuesta.generadoEn === 'string' && Array.isArray(respuesta.elementos));
      return { ...respuesta, elementos: respuesta.elementos.map(adaptarProgramacionApi), filtros: adaptarCatalogos(respuesta.filtros) };
    },
    async crear(datos, options) {
      return adaptarProgramacionApi(await cliente.postJson(RUTA, mapearCrearProgramacion(datos), options));
    },
    async proponer(datos, options) {
      const respuesta = await cliente.postJson(`${RUTA}/propuesta`, datos, options);
      const contextoValido = (fila) => esObjeto(fila) && esUuidPostgres(fila.idTrabajo ?? '')
        && typeof fila.titulo === 'string' && typeof fila.carrera === 'string'
        && Array.isArray(fila.estudiantes) && fila.estudiantes.every((nombre) => typeof nombre === 'string');
      exigir(Array.isArray(respuesta?.asignadas) && Array.isArray(respuesta.pendientes)
        && respuesta.asignadas.every((fila) => contextoValido(fila) && Array.isArray(fila.idEstudiantes)
          && mapearCrearProgramacion(fila))
        && respuesta.pendientes.every((fila) => contextoValido(fila) && typeof fila.motivo === 'string'));
      return respuesta;
    },
    async confirmarLote(filas, options) {
      const programaciones = filas.map(mapearCrearProgramacion);
      const resultados = [];
      for (let inicio = 0; inicio < programaciones.length; inicio += FILAS_CONFIRMACION_POR_SOLICITUD) {
        const grupo = programaciones.slice(inicio, inicio + FILAS_CONFIRMACION_POR_SOLICITUD);
        try {
          const respuesta = await cliente.postJson(`${RUTA}/confirmar-lote`, { programaciones: grupo }, options);
          const solicitadas = new Set(grupo.map(({ idTrabajo }) => idTrabajo));
          exigir(Array.isArray(respuesta?.resultados) && respuesta.resultados.length === solicitadas.size
            && respuesta.resultados.every((fila) => solicitadas.delete(fila?.idTrabajo)
              && (esUuidPostgres(fila.id ?? '') || typeof fila.error === 'string')));
          resultados.push(...respuesta.resultados);
        } catch (error) {
          return [
            ...resultados,
            ...grupo.map(({ idTrabajo }) => ({ idTrabajo, error: `${error.message} Actualice el cronograma antes de reintentar.` })),
            ...programaciones.slice(inicio + grupo.length).map(({ idTrabajo }) => ({ idTrabajo, error: 'Esta asignación aún no se envió.' })),
          ];
        }
      }
      return resultados;
    },
    async actualizar(datos, options) {
      const { id, dto } = mapearActualizacionProgramacion(datos);
      return adaptarProgramacionApi(await cliente.putJson(`${RUTA}/${encodeURIComponent(id)}`, dto, options));
    },
    async cambiarEstado({ id, estado }, options) {
      // Sin inicio ni fin real de la defensa: el único cambio de estado es cancelar.
      exigir(esUuidPostgres(id ?? '') && estado === 'CANCELADA');
      return adaptarProgramacionApi(await cliente.patchJson(`${RUTA}/${encodeURIComponent(id)}/estado`, { estado }, options));
    },
  };
}

const cliente = crearClienteHttp({
  baseUrl: API_BASE_URL,
  habilitado: FUENTE_PROGRAMACIONES === 'api',
  escriturasHabilitadas: true,
});

const programacionesApi = crearServicioProgramacionesApi(cliente);
export const capacidadesProgramacionesApi = (...args) => programacionesApi.capacidades(...args);
export const listarProgramacionesApi = (...args) => programacionesApi.listar(...args);
export const listarPaginaProgramacionesApi = (...args) => programacionesApi.listarPagina(...args);
export const listarTrabajosDisponiblesApi = (...args) => programacionesApi.trabajosDisponibles(...args);
export const consultarDisponibilidadSalaApi = (...args) => programacionesApi.consultarDisponibilidadSala(...args);
export const obtenerProgramacionApi = (...args) => programacionesApi.obtener(...args);
export const obtenerImpresionProgramacionesApi = (...args) => programacionesApi.impresion(...args);
export const crearProgramacionApi = (...args) => programacionesApi.crear(...args);
export const proponerProgramacionesApi = (...args) => programacionesApi.proponer(...args);
export const confirmarProgramacionesApi = (...args) => programacionesApi.confirmarLote(...args);
export const actualizarProgramacionApi = (...args) => programacionesApi.actualizar(...args);
export const cambiarEstadoProgramacionApi = (...args) => programacionesApi.cambiarEstado(...args);
