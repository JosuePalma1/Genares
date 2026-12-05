import { createReadStream } from 'node:fs';
import { rutaRecursoDocumental } from '../documentos/pdf-dibujo';
import { DataSource } from 'typeorm';
import { consultarTextosCalificacion } from '../configuracion/textos-calificacion';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { actorValidadoDe, SolicitudConIdentidad } from '../../../common/api/identidad-api';
import { RequiereCapacidades } from '../../../common/api/metadatos-api';
import { ActualizarVersionRubricaDto } from './dto/actualizar-version-rubrica.dto';
import { ActivarVersionRubricaDto, RetirarVersionRubricaDto } from './dto/activar-version-rubrica.dto';
import { ConsultarRubricasDto } from './dto/consultar-rubricas.dto';
import { CrearRubricaDto } from './dto/crear-rubrica.dto';
import { CrearVersionRubricaDto } from './dto/crear-version-rubrica.dto';
import {
  CrearRubricaCompletaDto,
  CrearVersionRubricaCompletaDto,
  VistaPreviaRubricaDto,
} from './dto/estructura-rubrica-completa.dto';
import { RubricasService } from './rubricas.service';

@Controller({ path: 'rubricas', version: '1' })
export class RubricasController {
  constructor(private readonly rubricas: RubricasService, private readonly db: DataSource) {}

  @Get()
  @RequiereCapacidades('rubricas:leer')
  listar(@Query() filtros: ConsultarRubricasDto) {
    return this.rubricas.listar(filtros);
  }

  @Get('plantilla-word')
  @RequiereCapacidades('rubricas:leer')
  plantillaWord() {
    const nombre = 'RUBRICA DEFENSA TRABAJO IC 5 PUNTOS.docx';
    return new StreamableFile(createReadStream(rutaRecursoDocumental(nombre)), {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      disposition: `attachment; filename="${nombre}"`,
    });
  }

  @Get('catalogos')
  @RequiereCapacidades('rubricas:leer')
  listarCatalogos() {
    return this.rubricas.listarCatalogos();
  }

  @Get('textos-calificacion')
  @RequiereCapacidades('rubricas:leer')
  textosCalificacion() {
    return consultarTextosCalificacion(this.db);
  }

  @Get('capacidades')
  @RequiereCapacidades('rubricas:leer')
  capacidades(@Req() solicitud: SolicitudConIdentidad) {
    return {
      puedeAdministrar: solicitud.identidadApi?.capacidades.includes('rubricas:administrar') ?? false,
    };
  }

  @Post()
  @RequiereCapacidades('rubricas:administrar')
  crear(
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: CrearRubricaDto,
  ) {
    return this.rubricas.crear(dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }

  @Post('vista-previa/pdf')
  @HttpCode(HttpStatus.OK)
  @RequiereCapacidades('rubricas:administrar')
  @Header('Access-Control-Expose-Headers', 'Content-Disposition')
  async vistaPrevia(@Body() dto: VistaPreviaRubricaDto) {
    const pdf = await this.rubricas.pdfVistaPrevia(dto);
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: 'inline; filename="rubrica-vista-previa.pdf"' });
  }

  @Post('completas')
  @RequiereCapacidades('rubricas:administrar')
  crearCompleta(
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: CrearRubricaCompletaDto,
  ) {
    return this.rubricas.crearCompleta(dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }

  @Get(':id/versiones')
  @RequiereCapacidades('rubricas:leer')
  listarVersiones(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.rubricas.listarVersiones(id);
  }

  @Post(':id/versiones')
  @RequiereCapacidades('rubricas:administrar')
  crearVersion(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: CrearVersionRubricaDto,
  ) {
    return this.rubricas.crearVersion(id, dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }

  @Post(':id/versiones/completas')
  @RequiereCapacidades('rubricas:administrar')
  crearVersionCompleta(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: CrearVersionRubricaCompletaDto,
  ) {
    return this.rubricas.crearVersionCompleta(id, dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }
}

@Controller({ path: 'versiones-rubrica', version: '1' })
export class VersionesRubricaController {
  constructor(private readonly rubricas: RubricasService) {}

  /** Vista previa en PDF de la versión, sin datos de evaluación; el navegador la abre en su visor. */
  @Get(':id/pdf')
  @RequiereCapacidades('rubricas:leer')
  @Header('Access-Control-Expose-Headers', 'Content-Disposition')
  async pdf(@Param('id', new ParseUUIDPipe()) id: string) {
    const pdf = await this.rubricas.pdfVersion(id);
    return new StreamableFile(pdf, { type: 'application/pdf', disposition: 'inline; filename="rubrica-vista-previa.pdf"' });
  }

  @Put(':id')
  @RequiereCapacidades('rubricas:administrar')
  actualizar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: ActualizarVersionRubricaDto,
  ) {
    return this.rubricas.actualizarVersion(id, dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }

  @Post(':id/activar')
  @HttpCode(HttpStatus.OK)
  @RequiereCapacidades('rubricas:administrar')
  activar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: ActivarVersionRubricaDto,
  ) {
    return this.rubricas.activarVersion(id, dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }

  @Post(':id/retirar')
  @HttpCode(HttpStatus.OK)
  @RequiereCapacidades('rubricas:administrar')
  retirar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Req() solicitud: SolicitudConIdentidad,
    @Headers('x-correlation-id') correlationId: string | string[] | undefined,
    @Body() dto: RetirarVersionRubricaDto,
  ) {
    return this.rubricas.retirarVersion(id, dto, actorValidadoDe(solicitud), correlationIdDe(correlationId));
  }
}

const correlationIdDe = (valor: string | string[] | undefined): string | null => {
  if (valor === undefined) return null;
  const id = Array.isArray(valor) ? valor[0] : valor;
  if (!id || id.length > 100 || !/^[A-Za-z0-9._:-]+$/.test(id)) {
    throw new BadRequestException('El identificador de correlación no es válido.');
  }
  return id;
};
