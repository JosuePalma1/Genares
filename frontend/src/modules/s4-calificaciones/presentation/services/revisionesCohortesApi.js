import { getJsonApi, postJsonApi, putJsonApi } from './clienteHttp';

const RUTA = '/seguimiento/cohortes/revisiones';

export async function cargarCapacidadesCohortes({ signal, solicitar = getJsonApi } = {}) {
  const datos = await solicitar(`${RUTA}/capacidades`, { signal });
  if (typeof datos?.puedeRevisar !== 'boolean') throw new Error('No se pudieron comprobar los permisos del reporte de cohortes.');
  return datos;
}

export async function consultarRevisionesCohortes(registros, solicitar = postJsonApi, opciones) {
  const cedulas = [...new Set(registros.map(({ cedula }) => cedula).filter(Boolean))];
  const revisiones = new Map();
  for (let inicio = 0; inicio < cedulas.length; inicio += 5000) {
    const consulta = { cedulas: cedulas.slice(inicio, inicio + 5000) };
    const respuesta = opciones ? await solicitar(`${RUTA}/consultar`, consulta, opciones) : await solicitar(`${RUTA}/consultar`, consulta);
    for (const revision of respuesta) revisiones.set(revision.cedula, revision);
  }
  return revisiones;
}

export function guardarRevisionCohortes(cedula, decision, version, solicitar = putJsonApi) {
  return solicitar(RUTA, {
    cedula, periodoIngreso: decision?.periodoIngreso ?? null, tipoIngreso: decision?.tipoIngreso ?? null, version,
  });
}

export function resolverFilasRevisadas(registros, revisiones) {
  const candidatos = new Map();
  for (const { cedula, periodoIngreso, fila } of registros) {
    const revision = revisiones.get(cedula);
    if (!revision?.tipoIngreso || revision.periodoIngreso !== periodoIngreso) continue;
    if (candidatos.has(cedula)) candidatos.set(cedula, null);
    else candidatos.set(cedula, { fila, tipoIngreso: revision.tipoIngreso });
  }
  return new Map([...candidatos].filter(([, fila]) => fila !== null));
}

export const cargarCarrerasCohortes = (opciones) => getJsonApi(`${RUTA}/carreras`, opciones);
export const cargarListadoCohortes = (codigo, opciones) => getJsonApi(`${RUTA}/listados/${encodeURIComponent(codigo)}`, opciones);
export const guardarListadoCohortes = (codigo, listado) => putJsonApi(`${RUTA}/listados/${encodeURIComponent(codigo)}`, listado);
