import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResumenCohortes } from './ResumenCohortes';

const fila = (datos) => ({
  filas: 10,
  ingresosRegulares: 8,
  graduaciones: 3,
  graduacionesRegulares: 3,
  elegibilidadPendiente: 1,
  plazos: { dentro: 2, depende_de_malla: 0, fuera: 1 },
  estados: { en_curso: 0, desercion: 0, permanencia: 0, por_verificar: 5 },
  aplicaTasa: true,
  tasa: null,
  enCurso: false,
  ...datos,
});

describe('dashboard de cohortes', () => {
  it('compara las tasas calculadas y conserva el cero real y el estado En curso', () => {
    const html = renderToStaticMarkup(<ResumenCohortes seleccionarIngreso={() => {}} filas={[
      fila({ periodoIngreso: '2019-2', tasa: 0.4945 }),
      fila({ periodoIngreso: '2022-2', tasa: 0 }),
      fila({ periodoIngreso: '2023-1', enCurso: true }),
    ]} />);
    expect(html).toContain('49,45');
    expect(html).toContain('0,00');
    expect(html).toContain('En curso');
    expect(html).toContain('15 por verificar');
    expect(html).toContain('Consultar cohorte 2019-2');
  });

  it('no representa la tasa como cero para un filtro de tipo excluido', () => {
    const html = renderToStaticMarkup(<ResumenCohortes filas={[
      fila({
        periodoIngreso: '2020-1', aplicaTasa: false, ingresosRegulares: 0, graduacionesRegulares: 0,
        estados: { en_curso: 0, desercion: 0, permanencia: 0, por_verificar: 0 },
      }),
    ]} />);
    expect(html).toContain('La tasa se calcula para ingresos regulares.');
    expect(html).not.toContain('0,00');
  });
});
