import { planificarSustentaciones, TrabajoPorProgramar } from './propuesta-programacion';

const fecha = '2027-01-04';
const jornada = { fechas: [fecha], inicio: 9 * 60, fin: 11 * 60, salas: ['Sala A', 'Sala B', 'Sala C'], duracion: 60 };
const general = { grupo: null, limite: 2 };
const trabajo = (idTrabajo: string, docentes = [idTrabajo], estudiantes = [idTrabajo], cupo: TrabajoPorProgramar['cupo'] = general): TrabajoPorProgramar => ({
  idTrabajo, docentes, estudiantes, cupo, horario: null,
});
const ahora = new Date('2026-12-30T12:00:00Z');

describe('propuesta masiva de sustentaciones', () => {
  it('evita cruces de tribunal y estudiante y usa salas distintas para trabajos simultáneos', () => {
    const resultado = planificarSustentaciones(jornada, [
      trabajo('A', ['docente-1'], ['estudiante-1']),
      trabajo('B', ['docente-1']),
      trabajo('C', ['docente-2'], ['estudiante-1']),
    ], [], ahora);
    expect(resultado.asignadas.map(({ horaProgramada, sala }) => [horaProgramada, sala])).toEqual([
      ['09:00', 'Sala A'], ['10:00', 'Sala A'], ['10:00', 'Sala B'],
    ]);
    expect(resultado.pendientes).toEqual([]);
  });

  it('respeta los cupos independientes, reservas existentes y reporta los trabajos sin espacio', () => {
    const resultado = planificarSustentaciones({ ...jornada, fin: 10 * 60 }, [
      trabajo('A'), trabajo('B'), trabajo('C', ['C'], ['C'], { grupo: 'TI', limite: 1 }),
    ], [{ fecha, inicio: 540, fin: 600, sala: ' sala a ', estudiantes: [], docentes: [], cupo: general }], ahora);
    expect(resultado.asignadas.map(({ idTrabajo, sala }) => [idTrabajo, sala])).toEqual([
      ['A', 'Sala B'], ['C', 'Sala C'],
    ]);
    expect(resultado.pendientes).toEqual([expect.objectContaining({ idTrabajo: 'B', motivo: expect.stringMatching(/límite/) })]);
  });

  it('respeta horarios vigentes y arma una agenda para más de cien trabajos', () => {
    const fechas = Array.from({ length: 20 }, (_, i) => `2027-01-${String(i + 4).padStart(2, '0')}`);
    const trabajos = Array.from({ length: 120 }, (_, i) => ({
      ...trabajo(String(i)), horario: { bloquearFechasPasadas: true, horaMinima: '10:00', horaMaxima: '12:00' },
    }));
    const resultado = planificarSustentaciones({ ...jornada, fechas, fin: 13 * 60 }, trabajos, [], ahora);
    expect(resultado.asignadas).toHaveLength(120);
    expect(resultado.asignadas.every(({ horaProgramada }) => horaProgramada >= '10:00' && horaProgramada <= '12:00')).toBe(true);
  });

  it('aprovecha un hueco que empieza fuera de la hora redonda', () => {
    const resultado = planificarSustentaciones({ ...jornada, fin: 11 * 60 + 30, salas: ['Sala A'] }, [trabajo('A')], [
      { fecha, inicio: 555, fin: 615, sala: 'Sala A', estudiantes: [], docentes: [], cupo: general },
    ], ahora);
    expect(resultado.asignadas[0]?.horaProgramada).toBe('10:15');
  });
});
