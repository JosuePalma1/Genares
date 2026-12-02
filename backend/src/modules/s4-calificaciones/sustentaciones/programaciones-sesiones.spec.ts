import { DataSource } from 'typeorm';
import { TrabajosService } from '../trabajos/trabajos.service';
import { CONSULTA_ESTUDIANTES_PROGRAMABLES, ProgramacionesSustentacionService } from './programaciones-sustentacion.service';
import { HorarioProgramacion } from './reglas-programacion-sustentacion';
import { CONSULTA_CRUCE_PERSONAS } from './ocupacion-programacion.sql';

/** RN-27 (motivo de reprogramación) y RN-28 (sesiones separadas para una bina). */
const TRABAJO = '11111111-1111-4111-8111-111111111111';
const SESION = 'aaaaaaaa-0000-4000-8000-000000000001';
const A = '55555555-5555-4555-8555-555555555551';
const B = '55555555-5555-4555-8555-555555555552';

function preparar(
  estudiantes: Array<{ id: string; programado: boolean }>,
  oralIniciada = false,
  horarioProgramacion?: HorarioProgramacion,
  limiteAlcanzado = false,
  personasOcupadas = false,
) {
  const query = jest.fn(async (sql: string, _parametros?: unknown[]) => {
    if (sql === CONSULTA_ESTUDIANTES_PROGRAMABLES) return estudiantes;
    if (sql === CONSULTA_CRUCE_PERSONAS) return [{ tribunal: personasOcupadas, estudiante: false }];
    if (sql.includes('FROM s4.procesos_evaluacion p') && sql.includes('JOIN s2.asignacion_tema a')) {
      return [{ id: 'p1', idAsignacion: TRABAJO, horarioProgramacion }];
    }
    if (sql.includes('AS tribunal')) return [{ tribunal: 2, cerradas: 2 }];
    if (sql.includes('INSERT INTO s4.programaciones_sustentacion')) return [{ id: SESION }];
    if (sql.includes('FROM s4.programaciones_sustentacion WHERE "id" = $1')) {
      return [{ id: SESION, idTrabajo: 'p1', estado: 'PROGRAMADA', duracionEstimadaMinutos: 60 }];
    }
    if (sql.includes('AS "iniciada"')) return [{ iniciada: oralIniciada }];
    if (sql.includes('AS "limiteAlcanzado"') && limiteAlcanzado) return [{ limiteAlcanzado, limite: 2, carrera: null }];
    return [];
  });
  const manager = { query };
  const dataSource = {
    manager,
    transaction: (_nivel: string, trabajo: (m: typeof manager) => unknown) => trabajo(manager),
  } as unknown as DataSource;
  const servicio = new ProgramacionesSustentacionService(dataSource, {} as TrabajosService);
  jest.spyOn(servicio, 'obtener').mockResolvedValue({ id: SESION, idTrabajo: TRABAJO, estado: 'PROGRAMADA' });
  const llamada = (fragmento: string) => query.mock.calls.find(([sql]) => sql.includes(fragmento));
  return { servicio, query, llamada };
}

const base = { idTrabajo: TRABAJO, fechaProgramada: '2026-12-15', horaProgramada: '09:00', sala: 'Sala 1' };

beforeEach(() => jest.useFakeTimers({ now: new Date('2026-12-01T12:00:00Z') }));
afterEach(() => jest.useRealTimers());

describe('creación de sesiones por estudiante', () => {
  it('vuelve a comprobar los cruces de personas al guardar una propuesta', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: false }], false, undefined, false, true);
    const resultado = await servicio.confirmarLote({ programaciones: [{ ...base, idEstudiantes: [A] }] }, 'actor', true, '');
    expect(resultado.resultados).toEqual([{ idTrabajo: TRABAJO, error: expect.stringMatching(/tribunal/) }]);
    expect(llamada('INSERT INTO s4.programaciones_sustentacion')).toBeUndefined();
  });

  it('informa el guardado y conserva el motivo de rechazo de cada trabajo del lote', async () => {
    const { servicio } = preparar([{ id: A, programado: false }, { id: B, programado: true }]);
    const otroTrabajo = '11111111-1111-4111-8111-111111111112';
    const resultado = await servicio.confirmarLote({ programaciones: [
      { ...base, idEstudiantes: [A] },
      { ...base, idTrabajo: otroTrabajo, idEstudiantes: [B] },
    ] }, 'actor', true, '');
    expect(resultado.resultados).toEqual([
      { idTrabajo: TRABAJO, id: SESION },
      { idTrabajo: otroTrabajo, error: expect.stringMatching(/ya tiene una programación/) },
    ]);
  });

  it('rechaza una tercera sustentación aunque se use otra sala', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: false }], false, undefined, true);
    await expect(servicio.crear(base, 'actor', true)).rejects.toThrow('límite de 2 sustentaciones simultáneas');
    expect(llamada('INSERT INTO s4.programaciones_sustentacion')).toBeUndefined();
  });
  it('rechaza una hora fuera de la política vigente antes de insertar la sesión', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: false }], false, {
      bloquearFechasPasadas: true, horaMinima: '10:00', horaMaxima: '18:00',
    });
    await expect(servicio.crear(base, 'actor', true)).rejects.toThrow('10:00 y 18:00');
    expect(llamada('INSERT INTO s4.programaciones_sustentacion')).toBeUndefined();
  });
  it('sin selección programa a toda la bina en una sesión conjunta', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: false }, { id: B, programado: false }]);
    await servicio.crear(base, 'actor', true);
    expect(llamada('INSERT INTO s4.programaciones_sustentacion')![1]![7]).toBe('CONJUNTA');
    expect(llamada('INSERT INTO s4.programacion_estudiante')![1]).toEqual([SESION, [A, B]]);
  });

  it('con un estudiante seleccionado crea una sesión individual separada', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: false }, { id: B, programado: false }]);
    await servicio.crear({ ...base, idEstudiantes: [B] }, 'actor', true);
    expect(llamada('INSERT INTO s4.programaciones_sustentacion')![1]![7]).toBe('INDIVIDUAL');
    expect(llamada('INSERT INTO s4.programacion_estudiante')![1]).toEqual([SESION, [B]]);
  });

  it('el segundo estudiante de la bina obtiene su propia sesión después', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: true }, { id: B, programado: false }]);
    await servicio.crear(base, 'actor', true);
    expect(llamada('INSERT INTO s4.programacion_estudiante')![1]).toEqual([SESION, [B]]);
  });

  it('no crea la sesión si el estudiante elegido ya tiene programación', async () => {
    const { servicio, llamada } = preparar([{ id: A, programado: true }, { id: B, programado: false }]);
    await expect(servicio.crear({ ...base, idEstudiantes: [A] }, 'actor', true)).rejects.toThrow('ya tiene una programación');
    expect(llamada('INSERT INTO s4.programaciones_sustentacion')).toBeUndefined();
  });
});

describe('reprogramación', () => {
  const cambio = { fechaProgramada: '2026-12-16', horaProgramada: '10:00', sala: 'Sala 2' };

  it('informa el bloqueo por evaluación oral antes de ofrecer el guardado', async () => {
    const { servicio } = preparar([], true);
    await expect(servicio.consultarDisponibilidadSala({ ...cambio, idProgramacion: SESION })).resolves.toMatchObject({
      disponible: false, motivo: 'EVALUACION_ORAL_INICIADA', mensaje: expect.stringMatching(/evaluación oral/),
    });
  });

  it('comprueba el cupo al reprogramar y excluye la propia sustentación', async () => {
    const { servicio, llamada } = preparar([], false, undefined, true);
    await expect(servicio.actualizar(SESION, { ...cambio, motivo: 'Cambio' }, 'actor'))
      .rejects.toThrow('límite de 2 sustentaciones simultáneas');
    expect(llamada('AS "limiteAlcanzado"')?.[1]).toEqual([cambio.fechaProgramada, cambio.horaProgramada, 60, SESION, TRABAJO, 2]);
    expect(llamada('UPDATE s4.programaciones_sustentacion')).toBeUndefined();
  });

  it('permite una fecha anterior si la política vigente la habilita', async () => {
    const fechaProgramada = '2026-11-30';
    const { servicio, llamada } = preparar([], false, {
      bloquearFechasPasadas: false, horaMinima: '09:00', horaMaxima: '18:00',
    });
    await servicio.actualizar(SESION, { ...cambio, fechaProgramada, motivo: 'Cambio' }, 'actor');
    expect(llamada('UPDATE s4.programaciones_sustentacion')?.[1]?.[1]).toBe(fechaProgramada);
  });
  it('exige motivo antes de abrir la transacción', async () => {
    const { servicio, query } = preparar([]);
    await expect(servicio.actualizar(SESION, { ...cambio, motivo: '  ' }, 'actor')).rejects.toThrow('motivo');
    expect(query).not.toHaveBeenCalled();
  });

  it('fija el motivo para el historial en la misma transacción del UPDATE', async () => {
    const { servicio, query } = preparar([]);
    await servicio.actualizar(SESION, { ...cambio, motivo: ' Cambio de aula ' }, 'actor');
    const llamadas = query.mock.calls.map(([sql]) => sql);
    const motivo = llamadas.findIndex((sql) => sql.includes("set_config('s4.motivo_cambio'"));
    const actualizacion = llamadas.findIndex((sql) => sql.includes('UPDATE s4.programaciones_sustentacion'));
    expect(motivo).toBeGreaterThan(-1);
    expect(motivo).toBeLessThan(actualizacion);
    expect(query.mock.calls[motivo][1]).toEqual(['actor', 'Cambio de aula']);
  });

  it('solo bloquea por orales iniciadas de los participantes de esa sesión', async () => {
    const { servicio, llamada } = preparar([], true);
    await expect(servicio.actualizar(SESION, { ...cambio, motivo: 'Cambio' }, 'actor')).rejects.toMatchObject({
      response: { details: [expect.stringMatching(/evaluación oral/)] },
    });
    const [sql, parametros] = llamada('AS "iniciada"')!;
    expect(sql).toContain('pe.programacion_sustentacion_id = sesion.id');
    expect(parametros).toEqual([SESION]);
  });
});
