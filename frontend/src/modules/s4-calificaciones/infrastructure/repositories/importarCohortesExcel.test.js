import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { strToU8, zipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { actualizarLibroCohortes, importarCohortesExcel, importarMatriculadosCorteExcel, leerCuadriculaCohortes } from './importarCohortesExcel';

const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const relaciones = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const texto = (ref, valor) => `<c r="${ref}" t="inlineStr"><is><t>${valor}</t></is></c>`;
const valor = (ref, contenido, tipo = 'n') => `<c r="${ref}" t="${tipo}"><v>${contenido}</v></c>`;
const hoja = (filas) => `<worksheet xmlns="${ns}"><sheetData>${filas}</sheetData></worksheet>`;
const encabezado = `<row r="8">${texto('B8', 'Identificación')}${texto('G8', 'periodo de ingreso')}${texto('H8', 'TIPO DE ALUMNO')}${texto('I8', 'PERIODO DE GRADUACION/graduado')}${texto('J8', 'observación')}</row>`;

function archivoExcel(filas, adicionales = {}) {
  const partes = {
    'xl/workbook.xml': `<workbook xmlns="${ns}" xmlns:r="${relaciones}"><sheets><sheet name="Sin datos" r:id="rId1"/><sheet name="Matriculados" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${relaciones}/worksheet" Target="worksheets/otra.xml"/><Relationship Id="rId2" Type="${relaciones}/worksheet" Target="/xl/worksheets/matriculados.xml"/></Relationships>`,
    'xl/worksheets/otra.xml': hoja(''),
    'xl/worksheets/matriculados.xml': hoja(filas),
    'xl/sharedStrings.xml': `<sst xmlns="${ns}"><si><r><t>Regu</t></r><r><t>lar</t></r></si></sst>`,
    ...adicionales,
  };
  const bytes = zipSync(Object.fromEntries(Object.entries(partes).map(([ruta, xml]) => [ruta, strToU8(xml)])));
  return { name: 'matriculados.xlsx', size: bytes.length, arrayBuffer: async () => bytes.buffer };
}

describe('lectura del Excel de cohortes de TI', () => {
  beforeEach(() => vi.stubGlobal('DOMParser', DOMParser));
  afterEach(() => vi.unstubAllGlobals());

  it('lee la hoja con encabezados y detecta cédulas repetidas aunque Excel haya omitido un cero', async () => {
    const archivo = archivoExcel(`${encabezado}
      <row r="10">${valor('B10', '123450001')}${texto('G10', '2020-1')}${valor('H10', 0, 's')}${texto('I10', '2024-2')}</row>
      <row r="12">${texto('B12', '0123450001')}${texto('G12', '2022-1')}${texto('H12', 'Homologante externo')}${texto('J12', '2024-1')}</row>`);
    const resultado = await importarCohortesExcel(archivo);
    expect(resultado.hoja).toBe('Matriculados');
    expect(resultado.registros).toMatchObject([
      { fila: 10, cedula: '0123450001', tipoIngreso: 'regular', periodoIngreso: '2020-1', periodoGraduacion: '2024-2', ultimoPeriodoObservado: null, incidencias: ['cedula_repetida'] },
      { fila: 12, cedula: '0123450001', tipoIngreso: 'homologacion_externa', periodoIngreso: '2022-1', periodoGraduacion: null, ultimoPeriodoObservado: '2024-1', incidencias: ['cedula_repetida'] },
    ]);
  });

  it('edita una celda y conserva las hojas al descargar e importar el libro', async () => {
    vi.stubGlobal('XMLSerializer', XMLSerializer);
    const archivo = archivoExcel(`${encabezado}<row r="9">${texto('B9', '0123450001')}${texto('G9', '2022-2')}</row>`);
    const hojas = await leerCuadriculaCohortes(archivo);
    const cambios = new Map([[hojas[1].ruta, new Map([[9, new Map([['I', '2026-1']])]])]]);
    const actualizado = await actualizarLibroCohortes(archivo, cambios);
    expect((await leerCuadriculaCohortes(actualizado)).map(({ nombre }) => nombre)).toEqual(['Sin datos', 'Matriculados']);
    expect((await importarCohortesExcel(actualizado)).registros[0].periodoGraduacion).toBe('2026-1');
  });

  it('lee el encabezado Tipo Alumno del listado de Software', async () => {
    const columnas = encabezado.replace('TIPO DE ALUMNO', 'Tipo Alumno')
      .replace('</row>', texto('C8', 'Apellidos') + texto('D8', 'Nombres') + '</row>');
    const archivo = archivoExcel(`${columnas}<row r="9">${texto('B9', '0123450001')}${texto('C9', 'Apellido')}${texto('D9', 'Nombre')}${texto('G9', '2022-2')}</row>`);
    const { registros } = await importarCohortesExcel(archivo, { codigo: 'DEV-SOFT', nombre: 'Software' });
    expect(registros).toMatchObject([{ nombreCompleto: 'Apellido Nombre', tipoIngreso: 'regular', periodoIngreso: '2022-2' }]);
  });

  it('conserva valores ambiguos para revisión y no infiere matrícula ni pensum', async () => {
    const archivo = archivoExcel(`${encabezado}
      <row r="11">${texto('B11', '1000000002')}${texto('G11', '20263')}${texto('H11', 'Interno sin detalle')}${texto('J11', '2024-3')}</row>`);
    const resultado = await importarCohortesExcel(archivo);
    expect(resultado.registros).toEqual([{
      fila: 11, cedula: '1000000002', periodoIngreso: null, tipoIngreso: null,
      periodoGraduacion: null, ultimoPeriodoObservado: null,
      original: { cedula: '1000000002', ingreso: '20263', tipo: 'Interno sin detalle', graduacion: '', observacion: '2024-3' },
      incidencias: ['periodo_ingreso_invalido', 'tipo_ingreso_sin_clasificar', 'observacion_invalida'],
    }]);
  });

  it('avisa si el archivo no tiene una hoja con los encabezados del listado', async () => {
    await expect(importarCohortesExcel(archivoExcel('<row r="1"><c r="A1"><v>2</v></c></row>')))
      .rejects.toThrow(/encabezados/);
  });

  it('distingue el cambio de carrera y la homologación interna de la vía regular', async () => {
    const archivo = archivoExcel(`${encabezado}
      <row r="10">${texto('B10', '1000000002')}${texto('G10', '2020-1')}${texto('H10', 'Reingreso - cambio de carrera')}</row>
      <row r="11">${texto('B11', '1000000003')}${texto('G11', '2020-1')}${texto('H11', 'Homologante Interno')}</row>`);
    const { registros } = await importarCohortesExcel(archivo);
    expect(registros.map(({ tipoIngreso }) => tipoIngreso)).toEqual(['cambio_carrera', 'homologacion_interna']);
  });

  it('lee períodos numéricos y fechas, toma pensum y matrícula vigentes e ignora subtotales', async () => {
    const cabecera = encabezado.replace('</row>', `${texto('K8', 'Pensum')}${texto('L8', 'Matrícula 2026-1')}</row>`);
    const archivo = archivoExcel(`${cabecera}
      <row r="10">${texto('B10', '1000000001')}${valor('G10', 20191)}${texto('K10', 'Rediseñado')}${texto('L10', 'Sí')}</row>
      <row r="11">${texto('B11', '1000000002')}${valor('G11', '2019-08-01', 'd')}${texto('H11', ' CÚPOS NIVELACIÓN ')}${texto('L11', 'No')}</row>
      <row r="12">${texto('B12', '1000000003')}<c r="G12" s="1"><v>43831</v></c>${texto('H12', 'Homlogante externo')}</row>
      <row r="13">${texto('B13', 'TOTAL')}${texto('G13', '2025-1')}</row>`, {
      'xl/styles.xml': `<styleSheet xmlns="${ns}"><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs></styleSheet>`,
    });
    const { registros } = await importarCohortesExcel(archivo);
    expect(registros).toMatchObject([
      { periodoIngreso: '2019-1', tipoIngreso: 'regular', semestresBase: 8, matriculasAlCorte: { '2026-1': true } },
      { periodoIngreso: '2019-2', tipoIngreso: 'regular', matriculasAlCorte: { '2026-1': false } },
      { periodoIngreso: '2020-1', tipoIngreso: 'homologacion_externa' },
    ]);
  });

  it('lee un listado de cédulas al corte y comprueba su período cuando la hoja lo incluye', async () => {
    const archivo = archivoExcel(`<row r="1">${texto('A1','Cédula')}${texto('B1','Período académico')}</row>
      <row r="2">${valor('A2', '123450001')}${texto('B2','2026-1')}</row>
      <row r="3">${texto('A3','0123450002')}${texto('B3','2026-2')}</row>
      <row r="4">${texto('A4','Subtotal')}</row>`);
    await expect(importarMatriculadosCorteExcel(archivo, '2026-1')).resolves.toEqual(new Set(['0123450001']));
    await expect(importarMatriculadosCorteExcel(archivo, '2025-2')).rejects.toThrow(/2025-2/);
  });

  it('no acepta el histórico como si fuera un listado de matrícula vigente', async () => {
    const historico = archivoExcel(`${encabezado}<row r="10">${texto('B10','1000000001')}${texto('G10','2020-1')}</row>`);
    await expect(importarMatriculadosCorteExcel(historico, '2026-1')).rejects.toThrow(/histórico/);
  });

  it('reúne niveles y titulación de distintas hojas sin duplicar cédulas', async () => {
    const hojaPadron = (ids) => `<row r="1">${texto('A1', 'Cédula')}</row>` +
      ids.map((cedula, index) => `<row r="${index + 2}">${texto(`A${index + 2}`, cedula)}</row>`).join('');
    const archivo = archivoExcel(hojaPadron(['1000000001', '1000000002']), {
      'xl/worksheets/otra.xml': hoja(hojaPadron(['1000000002', '1000000003'])),
    });
    await expect(importarMatriculadosCorteExcel(archivo, '2026-1')).resolves.toEqual(new Set([
      '1000000001', '1000000002', '1000000003',
    ]));
  });
});
