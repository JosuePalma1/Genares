const CLAVE_HISTORIAL = 'genares.historial-interno.v1';

export function esRutaInternaGenares(ruta) {
  if (typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.startsWith('//')) return false;
  try {
    const destino = new URL(ruta, 'https://genares.local');
    return destino.origin === 'https://genares.local'
      && destino.pathname !== '/'
      && destino.pathname !== '/entrar'
      && destino.pathname !== '/login';
  } catch {
    return false;
  }
}

export function origenConsultaValido(ruta) {
  if (!esRutaInternaGenares(ruta)) return null;
  const { pathname, search, hash } = new URL(ruta, 'https://genares.local');
  if (!/^\/(dashboard|cronograma|mis-evaluaciones|coordinacion|secretaria|consulta|trabajos(?:\/[a-z\d-]+)?)$/i.test(pathname)) return null;
  return `${pathname}${search}${hash}`;
}

export function puedeAccederRutaInterna(ruta) {
  if (!esRutaInternaGenares(ruta)) return false;
  return true;
}

export function resolverNavegacionRetorno({ rutaAnterior, rutaRespaldo }) {
  if (puedeAccederRutaInterna(rutaAnterior)) {
    return { destino: rutaAnterior, usarHistorial: true };
  }
  if (puedeAccederRutaInterna(rutaRespaldo)) {
    return { destino: rutaRespaldo, usarHistorial: false };
  }
  return { destino: '/dashboard', usarHistorial: false };
}

function leerHistorial(almacenamiento) {
  try {
    return JSON.parse(almacenamiento?.getItem(CLAVE_HISTORIAL) ?? '{}');
  } catch {
    return {};
  }
}

export function registrarRutaInterna(indice, ruta, almacenamiento = window.sessionStorage) {
  if (!Number.isInteger(indice) || indice < 0 || !esRutaInternaGenares(ruta)) return;
  const historial = leerHistorial(almacenamiento);
  historial[indice] = ruta;
  Object.keys(historial)
    .map(Number)
    .filter((entrada) => entrada > indice || entrada < indice - 50)
    .forEach((entrada) => delete historial[entrada]);
  try {
    almacenamiento?.setItem(CLAVE_HISTORIAL, JSON.stringify(historial));
  } catch {
    // El retorno conserva su ruta de respaldo si sessionStorage no esta disponible.
  }
}

export function obtenerRutaAnteriorInterna(indice, almacenamiento = window.sessionStorage) {
  if (!Number.isInteger(indice) || indice <= 0) return null;
  return leerHistorial(almacenamiento)[indice - 1] ?? null;
}
