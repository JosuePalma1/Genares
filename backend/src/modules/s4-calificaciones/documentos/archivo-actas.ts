import { ConflictException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { createHash } from 'node:crypto';
import { carreraValidaParaActa, notaAprobada, numeroActa, periodoValidoParaActa } from './reglas-acta';
import { PLANTILLAS } from './plantillas-institucionales';

/** Archiva una copia interna y su resultado; notas y umbral proceden siempre del servidor. */
export async function archivarActaEn(manager: EntityManager, datos: {
  trabajoId: string; estudianteId: string; carreraId: string; periodoId: string;
  periodo: string; carreraCodigo: string; formato: keyof typeof PLANTILLAS; actor: string;
  notaFinal: string; notaMinimaAplicada: string; escala?: number; aprobado: boolean;
}, render: (numero: string) => Promise<Buffer>) {
  if (!periodoValidoParaActa(datos.periodo) || !carreraValidaParaActa(datos.carreraCodigo)) {
    throw new Error('Carrera o período sin correspondencia institucional validada.');
  }
  const escala = datos.escala ?? 10;
  if (!Number.isInteger(escala) || escala < 1 || escala > 999 || datos.aprobado !== notaAprobada(datos.notaFinal, datos.notaMinimaAplicada, escala)) {
    throw new Error('El resultado del documento no coincide con la regla académica.');
  }
  // Bloquea la asociación del estudiante. También serializa dos intentos concurrentes
  // del mismo documento para que ambos devuelvan el mismo número y los mismos bytes.
  const [origen] = await manager.query(`SELECT proceso.id
    FROM s4.procesos_evaluacion proceso
    JOIN s2.asignacion_tema a ON a.id = proceso.asignacion_tema_id
    JOIN gen.tema t ON t.id = a.tema_id
    JOIN gen.carrera c ON c.id = t.carrera_id
    JOIN gen.periodo_academico p ON p.id = t.periodo_academico_id
    WHERE a.id=$1 AND proceso.estado_registro = 1 AND s4.estudiante_pertenece_asignacion(a.id, $2)
      AND c.id=$3 AND p.id=$4 AND c.codigo=$5 AND p.codigo=$6 FOR UPDATE OF proceso`,
  [datos.trabajoId, datos.estudianteId, datos.carreraId, datos.periodoId, datos.carreraCodigo, datos.periodo]);
  if (!origen) throw new Error('La identidad documental no coincide con el trabajo y su estudiante.');

  const [existente] = await manager.query(`SELECT id,numero,formato,consecutivo,generado_en AS "generadoEn",sha256,
    nota_final::text AS "notaFinal",nota_minima_aplicada::text AS "notaMinimaAplicada",escala_final AS escala,aprobado
    FROM s4.actas_archivadas WHERE id_proceso_evaluacion=$1 AND id_estudiante=$2 AND formato=$3 AND estado_registro=1`,
  [origen.id, datos.estudianteId, datos.formato]);
  if (existente) return { ...existente, reimpresa: true };

  const [actaRetirada] = await manager.query(`SELECT 1 FROM s4.actas_archivadas
    WHERE id_proceso_evaluacion=$1 AND id_estudiante=$2 AND formato=$3 AND estado_registro=0`,
  [origen.id, datos.estudianteId, datos.formato]);
  if (actaRetirada) throw new ConflictException('El acta está retirada de la consulta. Restáurela antes de volver a emitirla.');

  // Una sola secuencia por carrera y período, compartida por ambos formatos.
  const [contador] = await manager.query(`INSERT INTO s4.consecutivos_acta(id_carrera,periodo,ultimo)
    VALUES ($1,$2,1) ON CONFLICT(id_carrera,periodo)
    DO UPDATE SET ultimo=consecutivos_acta.ultimo+1 RETURNING ultimo`, [datos.carreraId, datos.periodo]);
  const numero = numeroActa(contador.ultimo, datos.periodo, datos.carreraCodigo);
  const pdf = await render(numero);
  const sha256 = createHash('sha256').update(pdf).digest('hex');
  const [acta] = await manager.query(`INSERT INTO s4.actas_archivadas
    (numero,id_carrera,id_periodo,periodo,consecutivo,id_proceso_evaluacion,id_estudiante,formato,revision,generado_por,pdf,sha256,
     generado_en,
     nota_final,nota_minima_aplicada,aprobado,escala_final)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now(),$13,$14,$15,$16)
    RETURNING id,numero,formato,consecutivo,generado_en AS "generadoEn",sha256,
      nota_final::text AS "notaFinal",nota_minima_aplicada::text AS "notaMinimaAplicada",escala_final AS escala,aprobado`,
  [numero, datos.carreraId, datos.periodoId, datos.periodo, contador.ultimo, origen.id,
    datos.estudianteId, datos.formato, PLANTILLAS[datos.formato].revision, datos.actor, pdf, sha256,
    datos.notaFinal, datos.notaMinimaAplicada, datos.aprobado, escala]);
  return { ...acta, reimpresa: false };
}
