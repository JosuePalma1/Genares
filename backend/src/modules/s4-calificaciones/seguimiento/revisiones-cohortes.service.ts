import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

export const TIPOS_REVISION_COHORTES = [
  'regular', 'homologacion_externa', 'homologacion_interna', 'cambio_carrera',
] as const;

export type TipoRevisionCohortes = typeof TIPOS_REVISION_COHORTES[number];
export interface RevisionCohortes {
  cedula: string;
  periodoIngreso: string | null;
  tipoIngreso: TipoRevisionCohortes | null;
  version: number;
}

const TABLA = 's4.revisiones_elegibilidad_cohortes_ti';
const CAMPOS = 'cedula, periodo_ingreso AS "periodoIngreso", tipo_ingreso AS "tipoIngreso", version';

@Injectable()
export class RevisionesCohortesService {
  constructor(private readonly datos: DataSource) {}

  async consultar(cedulas: string[]): Promise<RevisionCohortes[]> {
    return this.consultarSql(`
      SELECT DISTINCT ON (cedula) ${CAMPOS}
      FROM ${TABLA} WHERE cedula = ANY($1::varchar[])
      ORDER BY cedula, version DESC`, [cedulas]);
  }

  async guardar(datos: RevisionCohortes, actor: string): Promise<RevisionCohortes> {
    const resultados = await this.consultarSql(`
      INSERT INTO ${TABLA} (cedula, periodo_ingreso, tipo_ingreso, version, actor)
      SELECT $1::varchar, $2, $3, $4::integer + 1, $5
      WHERE $4::integer = COALESCE((SELECT MAX(version) FROM ${TABLA} WHERE cedula = $1::varchar), 0)
      ON CONFLICT (cedula, version) DO NOTHING
      RETURNING ${CAMPOS}`,
    [datos.cedula, datos.periodoIngreso, datos.tipoIngreso, datos.version, actor]);
    if (!resultados[0]) throw new ConflictException('La revisión de esta cédula ya cambió. Vuelve a cargar las revisiones.');
    return resultados[0];
  }

  private async consultarSql(sql: string, parametros: unknown[]): Promise<RevisionCohortes[]> {
    try {
      return await this.datos.query<RevisionCohortes[]>(sql, parametros);
    } catch (error) {
      const codigo = (error as { code?: string }).code;
      if (codigo === '42P01' || codigo === '42501') {
        throw new ServiceUnavailableException('El almacenamiento de revisiones de cohortes requiere instalación y permisos.');
      }
      throw error;
    }
  }
}
