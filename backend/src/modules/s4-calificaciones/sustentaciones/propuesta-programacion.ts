import {
  HORARIO_PROGRAMACION_PREDETERMINADO,
  minutosDesdeMedianoche,
  validarHorarioProgramacion,
  type HorarioProgramacion,
} from './reglas-programacion-sustentacion';

export interface CupoProgramacion {
  grupo: string | null;
  limite: number;
}

export interface TrabajoPorProgramar {
  idTrabajo: string;
  estudiantes: string[];
  docentes: string[];
  cupo: CupoProgramacion;
  horario: HorarioProgramacion | null;
}

export interface IntervaloSustentacion {
  fecha: string;
  inicio: number;
  fin: number;
  sala: string;
  estudiantes: string[];
  docentes: string[];
  cupo: CupoProgramacion;
}

export interface JornadaProgramacion {
  fechas: string[];
  inicio: number;
  fin: number;
  salas: string[];
  duracion: number;
}

export interface AsignacionPropuesta {
  idTrabajo: string;
  idEstudiantes: string[];
  fechaProgramada: string;
  horaProgramada: string;
  sala: string;
  duracionEstimadaMinutos: number;
}

export const MAXIMO_PROGRAMACIONES_LOTE = 250;
const minutosAHora = (minutos: number) =>
  `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`;
export const claveSala = (sala: string) => sala.trim().toLowerCase();

function alcanzaCupo(cruces: IntervaloSustentacion[], cupo: CupoProgramacion, inicio: number, fin: number): boolean {
  const marcas = new Map<number, number>();
  for (const cruce of cruces) {
    if (cruce.cupo.grupo !== cupo.grupo) continue;
    const desde = Math.max(inicio, cruce.inicio);
    const hasta = Math.min(fin, cruce.fin);
    marcas.set(desde, (marcas.get(desde) ?? 0) + 1);
    marcas.set(hasta, (marcas.get(hasta) ?? 0) - 1);
  }
  let cantidad = 0;
  return [...marcas].sort(([a], [b]) => a - b).some(([, cambio]) => {
    cantidad += cambio;
    return cantidad >= cupo.limite;
  });
}

export function planificarSustentaciones(
  jornada: JornadaProgramacion, trabajos: TrabajoPorProgramar[], ocupacion: IntervaloSustentacion[], ahora = new Date(),
) {
  const porFecha = new Map(jornada.fechas.map((fecha) => [fecha, [] as IntervaloSustentacion[]]));
  for (const intervalo of ocupacion) porFecha.get(intervalo.fecha)?.push(intervalo);
  const asignadas: AsignacionPropuesta[] = [];
  const pendientes: Array<{ idTrabajo: string; motivo: string }> = [];

  for (const trabajo of trabajos) {
    if (asignadas.length >= MAXIMO_PROGRAMACIONES_LOTE) {
      pendientes.push({ idTrabajo: trabajo.idTrabajo, motivo: 'Se alcanzó el máximo de 250 asignaciones por propuesta. Genere otro lote después de guardar este.' });
      continue;
    }

    const motivos = new Set<string>();
    let asignada = false;
    const horario = trabajo.horario ?? HORARIO_PROGRAMACION_PREDETERMINADO;
    const primerInicio = Math.max(jornada.inicio, minutosDesdeMedianoche(horario.horaMinima));
    const ultimoInicio = Math.min(jornada.fin - jornada.duracion, minutosDesdeMedianoche(horario.horaMaxima));
    if (primerInicio > ultimoInicio) motivos.add('horario institucional');
    for (const [fecha, intervalos] of porFecha) {
      if (primerInicio > ultimoInicio) break;
      try {
        validarHorarioProgramacion(fecha, minutosAHora(primerInicio), horario, ahora);
      } catch {
        motivos.add('horario institucional');
        continue;
      }
      // Un intervalo se libera al terminar una sesión activa, incluso fuera de la hora redonda.
      const inicios = new Set([
        primerInicio,
        ...intervalos.map(({ fin }) => Math.ceil(fin)).filter((fin) => fin > primerInicio && fin <= ultimoInicio),
      ]);
      for (const inicio of [...inicios].sort((a, b) => a - b)) {
        const hora = minutosAHora(inicio);
        const fin = inicio + jornada.duracion;
        const cruces = intervalos.filter((actual) => actual.inicio < fin && inicio < actual.fin);
        if (cruces.some((actual) => trabajo.docentes.some((id) => actual.docentes.includes(id)))) {
          motivos.add('tribunal ocupado');
          continue;
        }
        if (cruces.some((actual) => trabajo.estudiantes.some((id) => actual.estudiantes.includes(id)))) {
          motivos.add('estudiante ocupado');
          continue;
        }
        if (alcanzaCupo(cruces, trabajo.cupo, inicio, fin)) {
          motivos.add('límite de sustentaciones simultáneas');
          continue;
        }
        const sala = jornada.salas.find((nombre) => !cruces.some((actual) => claveSala(actual.sala) === claveSala(nombre)));
        if (!sala) {
          motivos.add('salas ocupadas');
          continue;
        }
        intervalos.push({ ...trabajo, fecha, inicio, fin, sala });
        asignadas.push({
          idTrabajo: trabajo.idTrabajo, idEstudiantes: trabajo.estudiantes, fechaProgramada: fecha, horaProgramada: hora,
          sala, duracionEstimadaMinutos: jornada.duracion,
        });
        asignada = true;
        break;
      }
      if (asignada) break;
    }
    if (!asignada) pendientes.push({
      idTrabajo: trabajo.idTrabajo,
      motivo: motivos.size ? `Sin cupo en la jornada seleccionada (${[...motivos].join(', ')}).` : 'No hay bloques completos en las fechas y horas seleccionadas.',
    });
  }
  return { asignadas, pendientes };
}
