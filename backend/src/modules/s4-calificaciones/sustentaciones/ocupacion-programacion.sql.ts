function docentesDelTribunal(asignacion: string): string {
  return `ARRAY(
    SELECT DISTINCT dcp.docente_id
    FROM s3.asignacion_tribunal at
    JOIN s3.miembros_tribunal mt ON mt.miembro_tribunal_id = at.miembro_tribunal_id
    JOIN s3.docente_carrera_periodo dcp ON dcp.docente_carrera_periodo_id = mt.docente_carrera_periodo_id
    WHERE at.asignacion_tema_id = ${asignacion}
  )`;
}

function estudiantesDeSesion(sesion: string): string {
  return `ARRAY(
    SELECT pe.id_estudiante FROM s4.programacion_estudiante pe
    WHERE pe.programacion_sustentacion_id = ${sesion} AND pe.estado_registro = 1
  )`;
}

export const CONSULTA_OCUPACION_JORNADA = `
SELECT s.fecha_programada::text AS fecha, s.sala, t.carrera_id AS "idCarrera",
  (EXTRACT(EPOCH FROM s.hora_programada) / 60)::float8 AS inicio,
  (EXTRACT(EPOCH FROM s.hora_fin_programada) / 60)::float8 AS fin,
  ${docentesDelTribunal('p.asignacion_tema_id')} AS docentes,
  ${estudiantesDeSesion('s.id')} AS estudiantes
FROM s4.programaciones_sustentacion s
JOIN s4.procesos_evaluacion p ON p.id = s.id_proceso_evaluacion
JOIN s2.asignacion_tema a ON a.id = p.asignacion_tema_id
JOIN gen.tema t ON t.id = a.tema_id
WHERE s.fecha_programada BETWEEN $1::date AND $2::date
  AND s.estado_registro = 1 AND s.estado <> 'CANCELADA'
`;

export const CONSULTA_CRUCE_PERSONAS = `
WITH solicitado AS (
  SELECT ${docentesDelTribunal('$4::uuid')} AS docentes,
    COALESCE($6::uuid[], ${estudiantesDeSesion('$5::uuid')}) AS estudiantes
), cruces AS (
  SELECT ${docentesDelTribunal('p.asignacion_tema_id')} AS docentes,
    ${estudiantesDeSesion('s.id')} AS estudiantes
  FROM s4.programaciones_sustentacion s
  JOIN s4.procesos_evaluacion p ON p.id = s.id_proceso_evaluacion
  WHERE s.fecha_programada = $1::date
    AND s.hora_programada < $2::time + make_interval(mins => $3::int)
    AND $2::time < s.hora_fin_programada
    AND s.estado_registro = 1 AND s.estado <> 'CANCELADA'
    AND ($5::uuid IS NULL OR s.id <> $5::uuid)
)
SELECT COALESCE(bool_or(c.docentes && r.docentes), false) AS tribunal,
  COALESCE(bool_or(c.estudiantes && r.estudiantes), false) AS estudiante
FROM cruces c CROSS JOIN solicitado r
`;
