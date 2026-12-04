import { nuevaCategoriaRubrica, nuevaEtapaRubrica, nuevoIndicadorRubrica, ESQUEMA_CALIFICACION } from './creacionRubricaCompleta';

export const MARCA_PLANTILLA_RUBRICA = 'GENARES-RUBRICA-V1';
export const COLUMNAS_PLANTILLA_RUBRICA = ['Etapa', 'Ámbito', 'Máximo etapa', 'Peso (%)', 'Categoría', 'Indicador', 'Puntos'];

export function leerPlantillaRubrica(filas) {
  const encabezado = filas.findIndex((fila) => COLUMNAS_PLANTILLA_RUBRICA.every((columna, i) => fila?.[i]?.trim() === columna));
  if (encabezado < 0) throw new Error('La plantilla debe conservar las siete columnas originales.');
  const etapas = [];
  const categorias = [];
  const avisos = [];
  const decimal = /^\d{1,3}(?:[.,]\d{1,2})?$/;
  let etapa;
  let categoria;
  for (const [indice, fila] of filas.slice(encabezado + 1).entries()) {
    if (!fila) break;
    if (!fila.some((celda) => celda?.trim())) continue;
    const [nombre, ambito, maximo, peso, grupo, descripcion, nota] = fila.map((celda) => celda.trim());
    const ubicacion = `Fila ${indice + 2}`;
    if (nombre) {
      const alcance = { trabajo: 'TRABAJO_COMPARTIDO', estudiante: 'ESTUDIANTE_INDIVIDUAL' }[ambito?.toLowerCase()];
      if (!alcance) throw new Error(`${ubicacion}: escribe Trabajo o Estudiante en Ámbito.`);
      if (!decimal.test(maximo) || Number(maximo.replace(',', '.')) > 100 || Number(maximo.replace(',', '.')) <= 0) {
        throw new Error(`${ubicacion}: el máximo de la etapa debe ser mayor que 0 y de hasta 100 puntos.`);
      }
      if (peso && (!decimal.test(peso) || Number(peso.replace(',', '.')) > 100 || Number(peso.replace(',', '.')) <= 0)) {
        throw new Error(`${ubicacion}: el peso debe ser mayor que 0 y de hasta 100 %.`);
      }
      etapa = { ...nuevaEtapaRubrica(etapas), nombre, alcance, valor: maximo.replace(',', '.'), porcentaje: peso?.replace(',', '.') || '', categorias: [] };
      etapas.push(etapa);
      categoria = undefined;
    } else if (ambito || maximo || peso) {
      throw new Error(`${ubicacion}: completa Etapa para registrar un nuevo ámbito, máximo o peso.`);
    }
    if (!etapa) throw new Error(`${ubicacion}: escribe el nombre de la primera etapa.`);
    if (grupo) {
      categoria = { ...nuevaCategoriaRubrica(etapa, categorias), nombre: grupo, indicadores: [] };
      etapa.categorias.push(categoria);
      categorias.push(categoria.codigo);
    }
    if (!categoria) throw new Error(`${ubicacion}: escribe el nombre de la categoría.`);
    if (!descripcion) throw new Error(`${ubicacion} · ${grupo || categoria.nombre}: falta la descripción del indicador.`);
    const puntos = nota?.replace(',', '.') || '';
    if (puntos && (!decimal.test(puntos) || Number(puntos) > 99.99)) {
      throw new Error(`${ubicacion} · ${categoria.nombre}: escribe de 0 a 99,99 en Puntos.`);
    }
    if (!puntos) avisos.push(`${ubicacion} · ${etapa.nombre} / ${categoria.nombre}: faltan los puntos de «${descripcion}».`);
    categoria.indicadores.push({ ...nuevoIndicadorRubrica(categoria.indicadores), descripcion, calificacionMaxima: puntos });
  }
  if (!etapas.length) throw new Error('Completa al menos una etapa con su categoría e indicador.');
  for (const etapa of etapas) {
    const indicadores = etapa.categorias.flatMap(({ indicadores }) => indicadores);
    const suma = indicadores.reduce((total, ind) => total + Math.round(Number(ind.calificacionMaxima) * 100), 0);
    if (indicadores.every((ind) => ind.calificacionMaxima) && suma !== Math.round(Number(etapa.valor) * 100)) {
      avisos.push(`${etapa.nombre}: los indicadores suman ${(suma / 100).toFixed(2)} puntos y el máximo de etapa es ${etapa.valor}.`);
    }
  }
  const porcentajes = etapas.some(({ porcentaje }) => porcentaje);
  if (porcentajes && etapas.reduce((suma, etapa) => suma + Math.round(Number(etapa.porcentaje) * 100), 0) !== 10000) {
    avisos.push('Los pesos de las etapas deben sumar 100 %.');
  }
  const total = etapas.reduce((suma, etapa) => suma + Math.round(Number(etapa.valor) * 100), 0) / 100;
  return { etapas, avisos, esquema: { modo: porcentajes ? ESQUEMA_CALIFICACION.PORCENTAJES : ESQUEMA_CALIFICACION.SUMA },
    escalaFinal: !porcentajes && Number.isInteger(total) && total <= 999 ? total : null };
}
