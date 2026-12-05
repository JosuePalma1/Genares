import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { calcularCohortes } from '../../domain/cohortes';
import { ESTADO_PERMISO } from '../../domain/navegacion';
import { Navegacion } from '../layouts/EstructuraAplicacion';
import PaginaCohortes, { agruparReporteCohortes, TablaCohortes } from './PaginaCohortes';

describe('reporte de cohortes de TI', () => {
  it('una ruta directa espera confirmación del servidor antes de mostrar el selector', () => {
    const html = renderToStaticMarkup(<MemoryRouter><PaginaCohortes /></MemoryRouter>);
    expect(html).toContain('Comprobando el acceso al reporte');
    expect(html).not.toContain('type="file"');
  });

  it('solo muestra la opción de Seguimiento con autorización confirmada', () => {
    const menu = (cohortes, movil) => renderToStaticMarkup(
      <MemoryRouter><Navegacion movil={movil} permisos={{ cohortes }} /></MemoryRouter>,
    );
    for (const movil of [false, true]) {
      expect(menu(ESTADO_PERMISO.PERMITIDO, movil)).toContain('href="/seguimiento/cohortes"');
      expect(menu(ESTADO_PERMISO.DENEGADO, movil)).not.toContain('href="/seguimiento/cohortes"');
      expect(menu(ESTADO_PERMISO.CONSULTANDO, movil)).not.toContain('href="/seguimiento/cohortes"');
    }
  });

  it('muestra los homologados al filtrar, sin sumarlos a la tasa de regulares', () => {
    const resultados = calcularCohortes([
      { fila: 10, cedula: '1000000001', tipoIngreso: 'regular', periodoIngreso: '2020-1', periodoGraduacion: '2025-1' },
      { fila: 11, cedula: '1000000002', tipoIngreso: 'homologacion_externa', periodoIngreso: '2020-1', periodoGraduacion: '2025-1' },
      { fila: 12, cedula: '1000000003', tipoIngreso: 'homologacion_interna', periodoIngreso: '2021-1' },
    ], { periodoCorte: '2026-1' });
    expect(agruparReporteCohortes(resultados, '2020-1', 'todos')).toMatchObject([
      { periodoIngreso: '2020-1', filas: 2, graduaciones: 2, ingresosRegulares: 1, tasa: null },
    ]);
    expect(agruparReporteCohortes(resultados, 'todos', 'homologacion_externa')).toMatchObject([
      { periodoIngreso: '2020-1', filas: 1, graduaciones: 1, ingresosRegulares: 0, tasa: null },
    ]);
    expect(agruparReporteCohortes(resultados, '2020-1', 'homologacion_interna')).toEqual([]);
  });

  it('mantiene la tasa por verificar cuando todavía falta confirmar la elegibilidad', () => {
    const resultado = calcularCohortes([
      { fila: 10, cedula: '1000000001', tipoIngreso: null, periodoIngreso: '2019-2', periodoGraduacion: '2025-1' },
      { fila: 11, cedula: '1000000002', tipoIngreso: 'homologacion_externa', periodoIngreso: '2020-1', periodoGraduacion: '2025-1' },
    ], { periodoCorte: '2026-1' });
    const html = renderToStaticMarkup(<TablaCohortes filas={agruparReporteCohortes(resultado, 'todos', 'todos')} />);
    expect(html).toContain('data-label="Tasa de cohorte buena">Por verificar</td>');
    expect(html).toContain('data-label="Tasa de cohorte buena">No aplica</td>');
  });

  it('muestra cero con dos decimales al completar la malla base y En curso antes del límite', () => {
    const resultado = calcularCohortes([
      { fila: 10, cedula: '1000000001', tipoIngreso: 'regular', periodoIngreso: '2022-2' },
      { fila: 11, cedula: '1000000002', tipoIngreso: 'regular', periodoIngreso: '2023-1' },
    ], { periodoCorte: '2026-1', fuenteExcel: true });
    const html = renderToStaticMarkup(<TablaCohortes filas={agruparReporteCohortes(resultado, 'todos', 'todos')} />);
    expect(html).toMatch(/data-label="Tasa de cohorte buena">0,00\s*%<\/td>/);
    expect(html).toContain('data-label="Tasa de cohorte buena">En curso</td>');
  });
});
