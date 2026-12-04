import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  Validate,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { AlcanceEtapaRubrica } from '../../../../common/domain/enums-dominio';

const decimalText = ({ value }: { value: unknown }): unknown => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return typeof value === 'string' ? value.trim() : value;
};
const decimalRegex = /^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/;
const codigoRegex = /^[A-Za-z][A-Za-z0-9_-]*$/;

export class IndicadorRubricaCompletaDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  label!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  descripcion!: string;

  @Transform(decimalText)
  @IsString()
  @Matches(decimalRegex)
  calificacionMaxima!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(32767)
  orden!: number;
}

export class CategoriaRubricaCompletaDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(10)
  @Matches(codigoRegex)
  codigo!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(240)
  nombre!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(32767)
  orden!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => IndicadorRubricaCompletaDto)
  indicadores!: IndicadorRubricaCompletaDto[];
}

export class EtapaRubricaCompletaDto {
  @IsOptional() @IsString() @MaxLength(220)
  tituloPresentacion?: string | null;

  @IsOptional() @IsString() @MaxLength(80)
  etiquetaParte?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  @Matches(codigoRegex)
  codigo!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(220)
  nombre!: string;

  @IsEnum(AlcanceEtapaRubrica)
  alcance!: AlcanceEtapaRubrica;

  /**
   * Esquema «porcentajes»: peso de la etapa en la nota final (todas las etapas lo llevan y suman 100).
   * Sin porcentaje (esquema «sumar puntos») las etapas se suman y deben dar la escala final.
   */
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Matches(decimalRegex)
  porcentaje?: string | null;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  descripcion?: string | null;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(32767)
  orden!: number;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CategoriaRubricaCompletaDto)
  categorias!: CategoriaRubricaCompletaDto[];
}

export class VigenciaEsperadaRubricaDto {
  @ValidateIf((dto: VigenciaEsperadaRubricaDto) => dto.versionId !== null)
  @IsUUID('loose')
  versionId!: string | null;
}

export class AsociacionCarreraRubricaDto {
  @IsUUID('loose')
  carreraId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  revision!: number;

  @IsBoolean()
  vigente!: boolean;

  @IsDefined()
  @ValidateNested()
  @Type(() => VigenciaEsperadaRubricaDto)
  vigenciaEsperada!: VigenciaEsperadaRubricaDto;
}

class IndicadorVistaPreviaRubricaDto {
  @IsString()
  descripcion!: string;

  @IsString()
  @Matches(/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$|^$/)
  valor!: string;
}

class CategoriaVistaPreviaRubricaDto {
  @IsString()
  @MaxLength(240)
  nombre!: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IndicadorVistaPreviaRubricaDto)
  indicadores!: IndicadorVistaPreviaRubricaDto[];
}

class EtapaVistaPreviaRubricaDto {
  @IsOptional() @IsEnum(AlcanceEtapaRubrica)
  alcance?: AlcanceEtapaRubrica;

  @IsOptional() @IsString() @MaxLength(220)
  tituloPresentacion?: string | null;

  @IsOptional() @IsString() @MaxLength(80)
  etiquetaParte?: string | null;

  @IsString()
  @MaxLength(220)
  nombre!: string;

  @IsOptional()
  @IsString()
  @Matches(decimalRegex)
  porcentaje?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CategoriaVistaPreviaRubricaDto)
  categorias!: CategoriaVistaPreviaRubricaDto[];
}

export class VistaPreviaRubricaDto {
  @IsOptional() @IsString() @MaxLength(240)
  encabezadoInstitucional?: string | null;

  @IsString()
  @MaxLength(220)
  modalidad!: string;

  @IsInt() @Min(1) @Max(999)
  escalaFinal!: number;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => EtapaVistaPreviaRubricaDto)
  etapas!: EtapaVistaPreviaRubricaDto[];
}

export class CrearRubricaCompletaDto {
  @IsOptional() @IsString() @MaxLength(240)
  encabezadoInstitucional?: string | null;

  @IsOptional() @IsString() @MaxLength(220)
  subtituloModalidad?: string | null;

  @ValidateIf((_dto, valor) => valor !== undefined)
  @IsInt() @Min(1) @Max(999)
  escalaFinal?: number;

  @IsUUID('loose')
  modalidadId!: string;

  @IsUUID('loose')
  periodoId!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(220)
  nombre!: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  descripcion?: string | null;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  version!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => EtapaRubricaCompletaDto)
  etapas!: EtapaRubricaCompletaDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AsociacionCarreraRubricaDto)
  carreras!: AsociacionCarreraRubricaDto[];
}

export class CrearVersionRubricaCompletaDto {
  @IsOptional() @IsString() @MaxLength(240)
  encabezadoInstitucional?: string | null;

  @IsOptional() @IsString() @MaxLength(220)
  subtituloModalidad?: string | null;

  @ValidateIf((_dto, valor) => valor !== undefined)
  @IsInt() @Min(1) @Max(999)
  escalaFinal?: number;

  @IsUUID('loose')
  periodoId!: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(30)
  version?: string;

  @IsOptional()
  @IsUUID('loose')
  copiarDesdeVersionId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2147483647)
  revisionBase?: number;

  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => EtapaRubricaCompletaDto)
  etapas?: EtapaRubricaCompletaDto[];

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => AsociacionCarreraRubricaDto)
  carreras!: AsociacionCarreraRubricaDto[];
}
