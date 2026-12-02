import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { calcularCohortes } from '../../domain/cohortes';
import { permiteReporteCohortes } from '../../domain/navegacionDemo';
import { Navegacion } from '../layouts/EstructuraAplicacion';
import PaginaCohortes, { agruparReporteCohortes, TablaCohortes } from './PaginaCohortes';

describe('reporte de cohortes de TI', () => {
  it('requiere sesión de Secretaría o Coordinación con acceso a TI', () => {
    expect(permiteReporteCohortes({ rol: 'SECRETARIA', carreras: ['TI', 'SOFT'] })).toBe(true);
    expect(permiteReporteCohortes({ rol: 'COORDINACION', carreras: ['DEV-TI'] })).toBe(true);
    expect(permiteReporteCohortes({ rol: 'COORDINACION', carreras: ['DEV-SOFT'] })).toBe(false);
    expect(permiteReporteCohortes({ rol: 'TRIBUNAL', carreras: ['DEV-TI'] })).toBe(false);
    expect(permiteReporteCohortes({ rol: 'SECRETARIA' })).toBe(false);
    expect(permiteReporteCohortes(null)).toBe(false);
  });

  it('una ruta directa sin sesión no muestra el selector de archivo', () => {
    const html = renderToStaticMarkup(<MemoryRouter><PaginaCohortes /></MemoryRouter>);
    expect(html).toContain('Reporte restringido');
    expect(html).not.toContain('type="file"');
  });

  it('el superusuario sin restricción de carrera puede abrir el reporte desde Seguimiento', () => {
    const usuarioDemo = { usuario: 'super.admin', rol: 'SUPERUSUARIO', carreras: null };
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/seguimiento/cohortes']}>
        <Routes>
          <Route element={<Outlet context={{ usuarioDemo }} />}>
            <Route path="/seguimiento/cohortes" element={<>
              <Navegacion rol={usuarioDemo.rol} carreras={usuarioDemo.carreras} rutaActual="/seguimiento/cohortes" />
              <PaginaCohortes />
            </>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(html).toContain('href="/seguimiento/cohortes"');
    expect(html).toContain('type="file"');
  });

  it('muestra la opción en el menú móvil según la carrera de la sesión', () => {
    const menu = (rol, carreras, permisosPersonalizados) => renderToStaticMarkup(
      <MemoryRouter><Navegacion movil rol={rol} carreras={carreras} permisosPersonalizados={permisosPersonalizados} /></MemoryRouter>,
    );
    expect(menu('SECRETARIA', ['DEV-TI'], ['documentos:emitir'])).toContain('href="/seguimiento/cohortes"');
    expect(menu('COORDINACION', ['TI'])).toContain('href="/seguimiento/cohortes"');
    expect(menu('COORDINACION', ['DEV-SOFT'])).not.toContain('href="/seguimiento/cohortes"');
    expect(menu(null, null)).not.toContain('href="/seguimiento/cohortes"');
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
