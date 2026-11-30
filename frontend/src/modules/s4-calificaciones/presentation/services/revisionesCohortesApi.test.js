import { describe, expect, it, vi } from 'vitest';
import { cargarCapacidadesCohortes, consultarRevisionesCohortes, guardarRevisionCohortes, resolverFilasRevisadas } from './revisionesCohortesApi';

const cedula = '0123450001';
const respuesta = { cedula, periodoIngreso: '2019-2', tipoIngreso: 'regular', version: 1 };

describe('revisiones persistidas de cohortes', () => {
  it('consulta el permiso y distingue el acceso de solo lectura', async () => {
    const solicitar = vi.fn().mockResolvedValue({ puedeRevisar: false });
    await expect(cargarCapacidadesCohortes({ solicitar })).resolves.toEqual({ puedeRevisar: false });
    expect(solicitar).toHaveBeenCalledWith('/seguimiento/cohortes/revisiones/capacidades', { signal: undefined });
    await expect(cargarCapacidadesCohortes({ solicitar: async () => ({}) })).rejects.toThrow(/permisos/);
  });
  it('consulta cédulas únicas y recupera la decisión aunque cambie la fila del Excel', async () => {
    const solicitar = vi.fn().mockResolvedValue([respuesta]);
    const registros = [{ cedula, fila: 9, periodoIngreso: '2019-1' }, { cedula, fila: 52, periodoIngreso: '2019-2' }];
    const revisiones = await consultarRevisionesCohortes(registros, solicitar);
    expect(solicitar).toHaveBeenCalledWith('/seguimiento/cohortes/revisiones/consultar', { cedulas: [cedula] });
    expect(resolverFilasRevisadas(registros, revisiones).get(cedula)).toEqual({ fila: 52, tipoIngreso: 'regular' });
    expect(resolverFilasRevisadas([...registros, { ...registros[1], fila: 53 }], revisiones).has(cedula)).toBe(false);
  });

  it('deshacer envía la versión previa y una decisión vacía', async () => {
    const solicitar = vi.fn().mockResolvedValue({ ...respuesta, tipoIngreso: null, periodoIngreso: null, version: 2 });
    await guardarRevisionCohortes(cedula, null, 1, solicitar);
    expect(solicitar).toHaveBeenCalledWith('/seguimiento/cohortes/revisiones',
      { cedula, periodoIngreso: null, tipoIngreso: null, version: 1 });
  });
});
