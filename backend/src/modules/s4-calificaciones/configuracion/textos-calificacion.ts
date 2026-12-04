import { ServiceUnavailableException } from '@nestjs/common';
import { Transform } from 'class-transformer';
import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { DataSource, EntityManager } from 'typeorm';

export class TextosCalificacionDto {
  @IsInt() @Min(1) @Max(999)
  escalaPredeterminada!: number;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(1) @MaxLength(240)
  encabezado!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(1) @MaxLength(220)
  escrita!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(1) @MaxLength(220)
  oral!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MaxLength(72)
  formatoParte!: string;
}

const predeterminados: TextosCalificacionDto = {
  encabezado: 'Rúbrica de evaluación de trabajo de integración curricular',
  escrita: 'Revisión proyecto escrito',
  oral: 'Sustentación del proyecto',
  formatoParte: 'Parte {parte}',
  escalaPredeterminada: 10,
};

export async function consultarTextosCalificacion(db: DataSource | EntityManager) {
  const [tabla] = await db.query("SELECT to_regclass('s4.textos_calificacion') AS tabla");
  if (!tabla?.tabla) return { ...predeterminados, disponible: false };
  const [registro] = await db.query('SELECT encabezado, escrita, oral, formato_parte AS "formatoParte",     (to_jsonb(t)->>\'escala_predeterminada\')::smallint AS "escalaPredeterminada" FROM s4.textos_calificacion t WHERE id = 1');
  return { ...predeterminados, ...registro, escalaPredeterminada: registro?.escalaPredeterminada ?? predeterminados.escalaPredeterminada, disponible: true } as TextosCalificacionDto & { disponible: boolean };
}

export async function guardarTextosCalificacion(db: DataSource, dto: TextosCalificacionDto) {
  if (!(await consultarTextosCalificacion(db)).disponible) {
    throw new ServiceUnavailableException('Aplica la instalación SQL de textos de calificación.');
  }
  await db.query(`INSERT INTO s4.textos_calificacion (id, encabezado, escrita, oral, formato_parte, escala_predeterminada)
    VALUES (1, $1, $2, $3, $4, $5)
    ON CONFLICT (id) DO UPDATE SET encabezado = EXCLUDED.encabezado,
      escrita = EXCLUDED.escrita, oral = EXCLUDED.oral, formato_parte = EXCLUDED.formato_parte, escala_predeterminada = EXCLUDED.escala_predeterminada`,
  [dto.encabezado, dto.escrita, dto.oral, dto.formatoParte, dto.escalaPredeterminada]);
  return { ...dto, disponible: true };
}
