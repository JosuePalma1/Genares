import { ConflictException, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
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

export interface ListadoCohortes { nombre: string; registros: unknown[]; version: number; libroBase64?: string | null; }

const TABLA = 's4.revisiones_elegibilidad_cohortes_ti';
const CAMPOS = 'cedula, periodo_ingreso AS "periodoIngreso", tipo_ingreso AS "tipoIngreso", version';

@Injectable()
export class RevisionesCohortesService {
  private readonly logger = new Logger(RevisionesCohortesService.name);

  constructor(private readonly datos: DataSource) {}

  async carreras() {
    return this.datos.query<Array<{ codigo: string; nombre: string }>>(
      'SELECT codigo, nombre FROM gen.carrera WHERE activo ORDER BY nombre, codigo',
    );
  }

  async listado(carrera: string) {
    const [listado] = await this.consultarSql<ListadoCohortes>(
      'SELECT nombre, registros, version, libro_base64 AS "libroBase64" FROM s4.listados_cohortes WHERE carrera = $1 ORDER BY version DESC LIMIT 1', [carrera], '020-libros-cohortes',
    );
    return listado ?? { nombre: null, registros: [], version: 0 };
  }

  async guardarListado(carrera: string, datos: ListadoCohortes, actor: string) {
    const [listado] = await this.consultarSql<ListadoCohortes>(`
      INSERT INTO s4.listados_cohortes (carrera, version, nombre, registros, actor, libro_base64)
      SELECT $1::varchar(30), $2::integer + 1, $3::varchar(255), $4::jsonb, $5::varchar(255), COALESCE($6::text,
        (SELECT libro_base64 FROM s4.listados_cohortes WHERE carrera = $1::varchar(30) AND version = $2::integer))
      WHERE $2::integer = COALESCE((SELECT max(version) FROM s4.listados_cohortes WHERE carrera = $1::varchar(30)), 0)
      ON CONFLICT (carrera, version) DO NOTHING
      RETURNING nombre, registros, version, libro_base64 AS "libroBase64"`, [carrera, datos.version, datos.nombre, JSON.stringify(datos.registros), actor, datos.libroBase64 ?? null], '020-libros-cohortes');
    if (!listado) throw new ConflictException('El listado cambió. Vuelve a cargarlo antes de guardar.');
    return listado;
  }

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

  private async consultarSql<T = RevisionCohortes>(sql: string, parametros: unknown[], migracion?: string): Promise<T[]> {
    try {
      return await this.datos.query<T[]>(sql, parametros);
    } catch (error) {
      const codigo = (error as { code?: string }).code;
      if (codigo === '42P01' || codigo === '42501' || (migracion && codigo === '42703')) {
        if (migracion) {
          const mensaje = codigo !== '42501'
            ? `Falta aplicar la migración ${migracion} en la base activa de Genares.`
            : `El rol de la aplicación no tiene acceso al listado de cohortes. Verifica los permisos de la migración ${migracion}.`;
          throw new ServiceUnavailableException({ message: mensaje, details: [mensaje] });
        }
        throw new ServiceUnavailableException('El almacenamiento de revisiones de cohortes requiere instalación y permisos.');
      }
      if (typeof codigo === 'string' && /^[0-9A-Z]{5}$/.test(codigo)) {
        this.logger.error(`Error SQL en RevisionesCohortesService (SQLSTATE ${codigo}).`);
      }
      throw error;
    }
  }
}
