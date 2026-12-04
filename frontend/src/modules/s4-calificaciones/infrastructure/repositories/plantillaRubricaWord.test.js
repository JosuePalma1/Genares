import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { leerPlantillaRubrica, COLUMNAS_PLANTILLA_RUBRICA } from '../../domain/plantillaRubrica';
import { plantillaRubricaWord } from './plantillaRubricaWord';

describe('Plantilla Word de Genares', () => {
  it('descarga una plantilla cuyo contenido se puede cargar como rúbrica', async () => {
    const archivo = new Uint8Array(await plantillaRubricaWord().arrayBuffer());
    const xml = strFromU8(unzipSync(archivo)['word/document.xml']);
    expect(xml).toContain('GENARES-RUBRICA-V1');
    const filas = Array.from(xml.matchAll(/<w:tr>(.*?)<\/w:tr>/gs), ([, fila]) =>
      Array.from(fila.matchAll(/<w:t>(.*?)<\/w:t>/gs), ([, texto]) => texto));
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
