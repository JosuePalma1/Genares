import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Post, Put, Req } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { actorValidadoDe, SolicitudConIdentidad } from '../../../common/api/identidad-api';
import { RequiereCapacidades } from '../../../common/api/metadatos-api';
import {
  RevisionCohortes, RevisionesCohortesService, TIPOS_REVISION_COHORTES, TipoRevisionCohortes,
} from './revisiones-cohortes.service';

class ConsultarRevisionesCohortesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(5000) @Matches(/^\d{10}$/, { each: true })
  cedulas!: string[];
}

class GuardarRevisionCohortesDto implements RevisionCohortes {
  @Matches(/^\d{10}$/)
  cedula!: string;

  @ValidateIf((dto: GuardarRevisionCohortesDto) => dto.periodoIngreso !== null)
  @Matches(/^20\d{2}-[12]$/)
  periodoIngreso!: string | null;

  @ValidateIf((dto: GuardarRevisionCohortesDto) => dto.tipoIngreso !== null)
  @IsIn(TIPOS_REVISION_COHORTES)
  tipoIngreso!: TipoRevisionCohortes | null;

  @IsInt() @Min(0) @Max(2147483646)
  version!: number;
}

class GuardarListadoCohortesDto {
  @IsString() @MinLength(1) @MaxLength(255)
  nombre!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(10000)
  registros!: Array<Record<string, unknown>>;

  @IsOptional() @IsString() @MaxLength(13981016) @Matches(/^[A-Za-z0-9+/]+={0,2}$/)
  libroBase64?: string;

  @IsInt() @Min(0) @Max(2147483646)
  version!: number;
}

function exigirAcceso(solicitud: SolicitudConIdentidad, escritura = false, carrera?: string) {
  const identidad = solicitud.identidadApi;
  if (identidad?.tipo === 'DESARROLLO_LOCAL') {
    if (!escritura || identidad.capacidades.includes('configuracion-academica:administrar')) return;
    throw new ForbiddenException('La identidad local no puede guardar revisiones.');
  }
  const rol = identidad?.rol;
  const alcance = identidad?.alcance;
  if (rol === 'SUPERUSUARIO') return;
  if (!alcance || alcance.soloTribunal || !alcance.carreras?.some((codigo) => carrera ? codigo === carrera : true)
    || (rol !== 'SECRETARIA' && (escritura || rol !== 'COORDINACION'))) {
    throw new ForbiddenException('La operación requiere un rol autorizado para la carrera.');
  }
}

@Controller({ path: 'seguimiento/cohortes/revisiones', version: '1' })
export class RevisionesCohortesController {
  constructor(private readonly servicio: RevisionesCohortesService) {}

  @Get('capacidades')
  @RequiereCapacidades('evaluaciones:leer')
  capacidades(@Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud);
    const identidad = solicitud.identidadApi;
    const puedeRevisar = identidad?.tipo === 'DESARROLLO_LOCAL'
      ? identidad.capacidades.includes('configuracion-academica:administrar')
      : ['SECRETARIA', 'SUPERUSUARIO'].includes(identidad?.rol ?? '');
    return { puedeRevisar };
  }

  @Get('carreras')
  @RequiereCapacidades('evaluaciones:leer')
  async carreras(@Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud);
    const carreras = await this.servicio.carreras();
    const identidad = solicitud.identidadApi;
    return carreras.filter(({ codigo }) => identidad?.tipo === 'DESARROLLO_LOCAL'
      || identidad?.rol === 'SUPERUSUARIO' || identidad?.alcance?.carreras?.includes(codigo));
  }

  @Get('listados/:carrera')
  @RequiereCapacidades('evaluaciones:leer')
  async listado(@Param('carrera') carrera: string, @Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud, false, carrera);
    await this.exigirCarrera(carrera);
    return this.servicio.listado(carrera);
  }

  @Put('listados/:carrera')
  @RequiereCapacidades('evaluaciones:leer')
  async guardarListado(@Param('carrera') carrera: string, @Body() datos: GuardarListadoCohortesDto, @Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud, true, carrera);
    await this.exigirCarrera(carrera);
    const filas = new Set();
    for (const registro of datos.registros) {
      if (!registro || !Number.isSafeInteger(registro.fila) || Number(registro.fila) <= 0
        || filas.has(registro.fila) || typeof registro.cedula !== 'string' || !/^\d{10}$/.test(registro.cedula)
        || ![null, ...TIPOS_REVISION_COHORTES].includes(registro.tipoIngreso as TipoRevisionCohortes | null)
        || !['tipoOriginal', 'nombreCompleto', 'apellido_1', 'apellido_2', 'nombre_1', 'nombre_2'].every((campo) =>
          registro[campo] === undefined || (typeof registro[campo] === 'string' && registro[campo].length <= 255))
        || (registro.incidencias !== undefined && (!Array.isArray(registro.incidencias)
          || !registro.incidencias.every((incidencia) => typeof incidencia === 'string')))
        || !['periodoIngreso', 'periodoGraduacion', 'ultimoPeriodoObservado'].every((campo) =>
          registro[campo] === null || (typeof registro[campo] === 'string' && /^20\d{2}-[12]$/.test(registro[campo])))) {
        throw new BadRequestException('El listado contiene una fila inválida.');
      }
      filas.add(registro.fila);
    }
    return this.servicio.guardarListado(carrera, datos, actorValidadoDe(solicitud));
  }

  private async exigirCarrera(carrera: string) {
    if (!(await this.servicio.carreras()).some(({ codigo }) => codigo === carrera)) {
      throw new BadRequestException('La carrera indicada no está activa.');
    }
  }

  @Post('consultar')
  @RequiereCapacidades('evaluaciones:leer')
  consultar(@Body() datos: ConsultarRevisionesCohortesDto, @Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud, false, solicitud.identidadApi?.alcance?.carreras?.includes('TI') ? 'TI' : 'DEV-TI');
    return this.servicio.consultar(datos.cedulas);
  }

  @Put()
  @RequiereCapacidades('evaluaciones:leer')
  guardar(@Body() datos: GuardarRevisionCohortesDto, @Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud, true, solicitud.identidadApi?.alcance?.carreras?.includes('TI') ? 'TI' : 'DEV-TI');
    if ((datos.periodoIngreso === null) !== (datos.tipoIngreso === null)) {
      throw new BadRequestException('Indica el período y la vía de ingreso, o deshaz ambos.');
    }
    return this.servicio.guardar(datos, actorValidadoDe(solicitud));
  }
}
