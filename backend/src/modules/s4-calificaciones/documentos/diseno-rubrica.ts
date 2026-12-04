import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { DataSource, EntityManager } from 'typeorm';

export class DisenoRubricaDto {
  @IsString() @MinLength(1) @MaxLength(80)
  nombre!: string;

  @IsIn(['Carlito', 'Helvetica', 'Times'])
  tipografia!: 'Carlito' | 'Helvetica' | 'Times';

  @Matches(/^#[0-9a-f]{6}$/i)
  colorTexto!: string;

  @Matches(/^#[0-9a-f]{6}$/i)
  colorBordes!: string;

  @IsInt() @Min(-10) @Max(24)
  desplazamientoEncabezado!: number;

  @IsInt() @Min(90) @Max(112)
  anchoTabla!: number;

  @IsBoolean()
  repetirColumnas!: boolean;

  @IsOptional() @IsString() @MaxLength(65000)
  @Matches(/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/)
  logo?: string | null;
}

export type DisenoRubrica = DisenoRubricaDto & { version: number };

export const DISENO_OFICIAL: DisenoRubrica = {
  version: 0,
  nombre: 'Formato oficial',
  tipografia: 'Carlito',
  colorTexto: '#000000',
  colorBordes: '#000000',
  desplazamientoEncabezado: 0,
  anchoTabla: 100,
  repetirColumnas: false,
  logo: null,
};

export async function consultarDisenosRubrica(db: DataSource | EntityManager, limite = 1) {
  const [tabla] = await db.query("SELECT to_regclass('s4.disenos_rubrica_pdf') AS tabla");
  if (!tabla?.tabla) return { disponible: false, disenos: [DISENO_OFICIAL] };
  const filas: Array<{ version: number; diseno: DisenoRubricaDto }> = await db.query(
    'SELECT version, diseno FROM s4.disenos_rubrica_pdf ORDER BY version DESC LIMIT $1', [limite],
  );
  return { disponible: true, disenos: [...filas.map(({ version, diseno }) => ({ ...diseno, version })), DISENO_OFICIAL] };
}

export function logoDisenoRubrica(logo: string | null | undefined): Buffer | undefined {
  if (!logo) return undefined;
  const separador = logo.indexOf(',');
  const datos = Buffer.from(logo.slice(separador + 1), 'base64');
  const png = datos.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpg = datos[0] === 255 && datos[1] === 216 && datos[2] === 255;
  if (datos.length > 48000 || (!png && !jpg)) throw new BadRequestException('Usa un logo PNG o JPG válido de hasta 48 KB.');
  if (png && (datos.length < 24 || datos.readUInt32BE(16) > 1600 || datos.readUInt32BE(20) > 1600)) {
    throw new BadRequestException('El logo debe medir hasta 1600 píxeles por lado.');
  }
  return datos;
}

export async function publicarDisenoRubrica(db: DataSource, diseno: DisenoRubricaDto, actor: string) {
  if (!(await consultarDisenosRubrica(db)).disponible) {
    throw new ServiceUnavailableException('Aplica la migración 018 para publicar diseños.');
  }
  return db.transaction(async (manager) => {
    await manager.query('SELECT pg_advisory_xact_lock(739402168)');
    const [registro] = await manager.query(
      `INSERT INTO s4.disenos_rubrica_pdf (version, diseno, publicado_por)
       SELECT COALESCE(MAX(version), 0) + 1, $1::jsonb, $2 FROM s4.disenos_rubrica_pdf
       RETURNING version`, [JSON.stringify(diseno), actor],
    );
    return { ...diseno, version: registro.version };
  });
}
