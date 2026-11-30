import { BadRequestException, Body, Controller, ForbiddenException, Get, Post, Put, Req } from '@nestjs/common';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';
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

function exigirAcceso(solicitud: SolicitudConIdentidad, escritura = false) {
  const identidad = solicitud.identidadApi;
  if (identidad?.tipo === 'DESARROLLO_LOCAL') {
    if (!escritura || identidad.capacidades.includes('configuracion-academica:administrar')) return;
    throw new ForbiddenException('La identidad local no puede guardar revisiones.');
  }
  const rol = identidad?.rol;
  const alcance = identidad?.alcance;
  if (rol === 'SUPERUSUARIO') return;
  if (!alcance || alcance.soloTribunal || !alcance.carreras?.some((carrera) => ['TI', 'DEV-TI'].includes(carrera))
    || (rol !== 'SECRETARIA' && (escritura || rol !== 'COORDINACION'))) {
    throw new ForbiddenException('La operación requiere un rol autorizado para cohortes de TI.');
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

  @Post('consultar')
  @RequiereCapacidades('evaluaciones:leer')
  consultar(@Body() datos: ConsultarRevisionesCohortesDto, @Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud);
    return this.servicio.consultar(datos.cedulas);
  }

  @Put()
  @RequiereCapacidades('evaluaciones:leer')
  guardar(@Body() datos: GuardarRevisionCohortesDto, @Req() solicitud: SolicitudConIdentidad) {
    exigirAcceso(solicitud, true);
    if ((datos.periodoIngreso === null) !== (datos.tipoIngreso === null)) {
      throw new BadRequestException('Indica el período y la vía de ingreso, o deshaz ambos.');
    }
    return this.servicio.guardar(datos, actorValidadoDe(solicitud));
  }
}
