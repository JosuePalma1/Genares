import { describe, expect, it } from 'vitest';
import { calcularCohortes } from './cohortes';

const fila = (numero, campos = {}) => ({
  fila: numero,
  cedula: String(numero).padStart(10, '0'),
  tipoIngreso: 'regular',
  periodoIngreso: '2020-1',
  incidencias: [],
  ...campos,
});

describe('calcularCohortes', () => {
  it('separa los tres rangos observables y deja por verificar el historial que falta en el Excel', () => {
    const resultado = calcularCohortes([
      fila(10, { periodoGraduacion: '2025-1' }),
      fila(11, { periodoGraduacion: '2025-2' }),
      fila(12, { periodoGraduacion: '2026-1' }),
      fila(13, { ultimoPeriodoObservado: '2024-2' }),
    ], { periodoCorte: '2026-1' });

    expect(resultado.estudiantes.map(({ semestresHastaGraduacion, plazo, cohorteBuena, estado }) =>
      [semestresHastaGraduacion, plazo, cohorteBuena, estado])).toEqual([
      [11, 'dentro', 'por_verificar', 'graduado'],
      [12, 'depende_de_malla', 'por_verificar', 'graduado'],
      [13, 'fuera', 'fuera', 'graduado'],
      [null, 'sin_graduacion', 'por_verificar', 'por_verificar'],
    ]);
    expect(resultado.estudiantes[3].ultimoPeriodoObservado).toBe('2024-2');
    expect(resultado.cohortes[0]).toMatchObject({
      ingresosRegulares: 4, graduadosObservados: 3, plazos: { dentro: 1, depende_de_malla: 1, fuera: 1 }, tasa: null,
    });
  });

  it('cuenta tres ausencias confirmadas y conserva el episodio al reingresar', () => {
    const estudiante = fila(10, { periodoIngreso: '2024-2', matriculas: {
      '2025-1': false, '2025-2': false, '2026-1': false, '2026-2': true,
    } });
    const evaluar = (periodoCorte) => calcularCohortes([estudiante], { periodoCorte }).estudiantes[0];
    expect(evaluar('2025-2').estado).toBe('por_verificar');
    expect(evaluar('2026-1')).toMatchObject({
      estado: 'desercion', episodios: [{ periodoDesercion: '2026-1', periodoReingreso: null }],
    });
    expect(evaluar('2026-2')).toMatchObject({
      estado: 'permanencia', cohorteBuena: 'fuera',
      episodios: [{ periodoDesercion: '2026-1', periodoReingreso: '2026-2' }],
    });
  });

  it('distingue una pausa de dos semestres y no une rachas separadas por datos faltantes', () => {
    const resultado = calcularCohortes([
      fila(10, { periodoIngreso: '2024-2', matriculas: { '2025-1': false, '2025-2': false, '2026-1': true, '2026-2': true } }),
      fila(11, { periodoIngreso: '2024-2', matriculas: { '2025-1': false, '2026-1': false, '2026-2': false } }),
    ], { periodoCorte: '2026-2' });
    expect(resultado.estudiantes.map(({ estado, episodios }) => [estado, episodios]))
      .toEqual([['en_curso', []], ['por_verificar', []]]);
  });

  it('una matrícula al corte no aclara por sí sola si hubo deserción en los períodos desconocidos', () => {
    const [estudiante] = calcularCohortes([
      fila(10, { periodoIngreso: '2024-2', matriculas: { '2026-2': true } }),
    ], { periodoCorte: '2026-2' }).estudiantes;
    expect(estudiante).toMatchObject({ estado: 'por_verificar', episodios: [] });
  });

  it('mantiene pendiente la fecha exacta si faltan datos entre la deserción y la matrícula confirmada', () => {
    const [estudiante] = calcularCohortes([
      fila(10, { periodoIngreso: '2023-2', matriculas: {
        '2024-1': false, '2024-2': false, '2025-1': false, '2026-1': true,
      } }),
    ], { periodoCorte: '2026-1' }).estudiantes;
    expect(estudiante).toMatchObject({ estado: 'permanencia', episodios: [{
      periodoDesercion: '2025-1', periodoReingreso: null, matriculadoAlVolverAObservar: '2026-1',
    }] });
  });

  it('aplica la malla confirmada y excluye cambios de carrera y duplicados de la tasa', () => {
    const matriculas = Object.fromEntries(
      ['2020-2', '2021-1', '2021-2', '2022-1', '2022-2', '2023-1', '2023-2', '2024-1', '2024-2', '2025-1']
        .map((periodo) => [periodo, true]),
    );
    const datos = [
      fila(10, { periodoGraduacion: '2025-2', semestresBase: 9, matriculas }),
      fila(11, { periodoGraduacion: '2025-2', semestresBase: 8 }),
      fila(12, { tipoIngreso: 'cambio_carrera' }),
    ];
    const opciones = { periodoCorte: '2025-2', graduacionesCompletas: true };
    expect(calcularCohortes(datos, opciones).cohortes[0]).toMatchObject({
      ingresosRegulares: 2, excluidos: 1, graduacionesElegibles: 1, tasa: 0.5,
    });
    expect(calcularCohortes([...datos, fila(13, { cedula: datos[2].cedula })], opciones).cohortes[0])
      .toMatchObject({ ingresosRegulares: 2, elegibilidadPendiente: 2, tasa: null });
  });

  it('respeta el corte y no publica una tasa final para una ventana abierta', () => {
    const resultado = calcularCohortes([
      fila(10, { periodoIngreso: '2024-1', periodoGraduacion: '2027-1', semestresBase: 8 }),
      fila(11, { periodoIngreso: '2026-2' }),
    ], { periodoCorte: '2026-1', graduacionesCompletas: true });
    expect(resultado.estudiantes).toHaveLength(1);
    expect(resultado.estudiantes[0].periodoGraduacion).toBeNull();
    expect(resultado.cohortes[0]).toMatchObject({ ventanaAbierta: true, graduadosObservados: 0, tasa: null });
  });

  it('usa la malla por época cuando falta el pensum y calcula la tasa de seguimiento del Excel', () => {
    const r = calcularCohortes([
      fila(10, { periodoIngreso: '2018-1', periodoGraduacion: '2023-2' }),
      fila(11, { periodoIngreso: '2018-1', periodoGraduacion: '2023-2', semestresBase: 8 }),
      fila(12, { periodoIngreso: '2018-1' }),
      fila(13, { periodoIngreso: '2022-1', periodoGraduacion: '2027-2' }),
    ], { periodoCorte: '2027-2', fuenteExcel: true });
    expect(r.estudiantes.map((e) => e.plazo)).toEqual(['dentro', 'fuera', 'sin_graduacion', 'fuera']);
    expect(r.cohortes[0].tasa).toBeCloseTo(1 / 3);
  });

  it('cruza el padrón del corte con Observación y cuenta solo semestres sin matrícula', () => {
    const registros = [
      fila(10, { ultimoPeriodoObservado: '2024-2' }),
      fila(11, { ultimoPeriodoObservado: '2024-2' }),
      fila(12, { ultimoPeriodoObservado: '2025-1' }),
      fila(13, { periodoGraduacion: '2025-1', ultimoPeriodoObservado: '2024-2' }),
      fila(14),
    ];
    const r = calcularCohortes(registros, {
      periodoCorte: '2026-2', fuenteExcel: true,
      matriculadosAlCorte: new Set([registros[0].cedula, registros[2].cedula]),
    });
    expect(r.estudiantes.map((e) => e.estado)).toEqual(['permanencia', 'desercion', 'permanencia', 'graduado', 'desercion']);
    expect(r.estudiantes[0].episodios[0]).toMatchObject({ periodoDesercion: '2026-1', periodoReingreso: null, matriculadoAlVolverAObservar: '2026-2' });
    expect(calcularCohortes(registros, {
      periodoCorte: '2026-1', fuenteExcel: true, matriculadosAlCorte: new Set([registros[0].cedula]),
    }).estudiantes[0].estado).toBe('permanencia');
  });

  it('usa la última matrícula disponible si falta Observación', () => {
    const [r] = calcularCohortes([
      fila(10, { matriculasAlCorte: { '2024-2': true, '2026-1': false } }),
    ], { periodoCorte: '2026-1', fuenteExcel: true }).estudiantes;
    expect(r).toMatchObject({ estado: 'desercion', episodios: [{ periodoDesercion: '2026-1' }] });
  });

  it('muestra la tasa acumulada desde el último semestre base y sigue admitiendo graduaciones en gracia', () => {
    const registros = [
      fila(10, { periodoIngreso: '2021-2', periodoGraduacion: '2026-1' }),
      fila(11, { periodoIngreso: '2022-2' }),
      fila(12, { periodoIngreso: '2023-1' }),
    ];
    const { cohortes } = calcularCohortes(registros, { periodoCorte: '2026-1', fuenteExcel: true });
    expect(cohortes.map(({ enCurso, ventanaAbierta, tasa }) => [enCurso, ventanaAbierta, tasa]))
      .toEqual([[false, true, 1], [false, true, 0], [true, true, null]]);
  });

  it('una revisión elige un solo registro por cédula para la cohorte', () => {
    const cedula = '1000000001';
    const registros = [
      fila(10, { cedula, tipoIngreso: null, periodoIngreso: '2018-1', incidencias: ['cedula_repetida'] }),
      fila(11, { cedula, periodoIngreso: '2019-2', incidencias: ['cedula_repetida'] }),
    ];
    const { estudiantes, cohortes } = calcularCohortes(registros, {
      periodoCorte: '2026-1', fuenteExcel: true, revisiones: new Map([[cedula, { fila: 10, tipoIngreso: 'regular' }]]),
    });
    expect(estudiantes.map(e => e.elegibilidad)).toEqual(['regular', 'excluido']);
    expect(cohortes.map(c => [c.ingresosRegulares, c.elegibilidadPendiente])).toEqual([[1, 0], [0, 0]]);
  });

  it('usa ingreso para ausencia al corte sin Observación y aplica la brecha de reingreso pedida', () => {
    const registros = [
      fila(10, { periodoIngreso: '2024-2', ultimoPeriodoObservado: '2024-2' }),
      fila(11, { periodoIngreso: '2024-2' }),
      fila(12, { periodoIngreso: '2024-2' }),
    ];
    const { estudiantes } = calcularCohortes(registros, {
      periodoCorte: '2026-1', fuenteExcel: true,
      matriculadosAlCorte: new Set([registros[0].cedula, registros[2].cedula]),
    });
    expect(estudiantes.map(e => e.estado)).toEqual(['permanencia', 'desercion', 'en_curso']);
    expect(estudiantes[0].episodios[0]).toMatchObject({ periodoDesercion: null, matriculadoAlVolverAObservar: '2026-1' });
    expect(estudiantes[1].episodios[0].periodoDesercion).toBe('2026-1');
  });
});

it('distingue los cuatro tramos, conserva el ingreso regular más reciente y excluye el reingreso confirmado', () => {
  const registros = [
    fila(1, { periodoIngreso: '2018-1' }),
    fila(2, { cedula: '0000000001', periodoIngreso: '2020-1', periodoGraduacion: '2023-2', tipoIngreso: null }),
    fila(3, { periodoGraduacion: '2024-1' }),
    fila(4, { periodoGraduacion: '2024-2' }),
    fila(5, { periodoGraduacion: '2025-1' }),
    fila(6, { periodoGraduacion: '2025-1', matriculas: {
      '2020-2': false, '2021-1': false, '2021-2': false, '2022-1': true,
    } }),
  ];
  const resultado = calcularCohortes(registros, { periodoCorte: '2026-1', fuenteExcel: true, reglasSecretaria: true, baseFija: 8 });
  expect(resultado.estudiantes.map(({ tramo }) => tramo)).toEqual([null, 0, 1, 2, 3, null]);
  expect(resultado.cohortes.find(({ periodoIngreso }) => periodoIngreso === '2020-1').tasa).toBe(4 / 5);
});
