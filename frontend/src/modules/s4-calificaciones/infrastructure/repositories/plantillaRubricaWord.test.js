import { describe, expect, it } from 'vitest';
import { leerPlantillaRubrica, COLUMNAS_PLANTILLA_RUBRICA } from '../../domain/plantillaRubrica';

describe('Plantilla Word de Genares', () => {
  it('conserva la compatibilidad con las plantillas estructuradas que ya se descargaron', () => {
    const filas = [
      COLUMNAS_PLANTILLA_RUBRICA,
      ['Escrita', 'Trabajo', '5', '', 'Presentación', 'Describe el proyecto', '2'],
      ['', '', '', '', '', 'Justifica el problema', '3'],
      ['Oral', 'Estudiante', '5', '', 'Defensa', 'Sustenta la propuesta', '5'],
    ];
    const resultado = leerPlantillaRubrica(filas);
    expect(resultado.escalaFinal).toBe(10);
    expect(resultado.avisos).toEqual([]);
    expect(resultado.etapas.map(({ nombre, valor }) => [nombre, valor])).toEqual([['Escrita', '5'], ['Oral', '5']]);
  });

  it('localiza los puntos faltantes e impide cargar un indicador sin descripción', () => {
    const filas = [COLUMNAS_PLANTILLA_RUBRICA, ['Escrita', 'Trabajo', '5', '', 'Presentación', 'Describe el proyecto', '']];
    expect(leerPlantillaRubrica(filas).avisos).toEqual([expect.stringContaining('Fila 2')]);
    filas[1][5] = '';
    expect(() => leerPlantillaRubrica(filas)).toThrow(/Fila 2/);
  });
});
