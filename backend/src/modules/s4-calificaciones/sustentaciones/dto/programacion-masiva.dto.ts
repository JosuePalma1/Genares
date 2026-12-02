import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsInt, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MAXIMO_PROGRAMACIONES_LOTE } from '../propuesta-programacion';
import { FORMATO_HORA_PROGRAMACION } from '../reglas-programacion-sustentacion';
import { CrearProgramacionDto } from './crear-programacion.dto';

export class ProponerProgramacionesDto {
  @IsUUID('loose')
  periodoId!: string;

  @IsArray() @ArrayMaxSize(50) @ArrayUnique() @IsUUID('loose', { each: true })
  carrerasIds!: string[];

  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  desde!: string;

  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/)
  hasta!: string;

  @IsString() @Matches(FORMATO_HORA_PROGRAMACION)
  horaInicio!: string;

  @IsString() @Matches(FORMATO_HORA_PROGRAMACION)
  horaFin!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7) @ArrayUnique()
  @IsInt({ each: true }) @Min(0, { each: true }) @Max(6, { each: true })
  dias!: number[];

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(160, { each: true })
  salas!: string[];

  @IsInt() @Min(1) @Max(240)
  duracionEstimadaMinutos!: number;
}

export class ConfirmarProgramacionesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAXIMO_PROGRAMACIONES_LOTE)
  @ArrayUnique((programacion) => typeof programacion?.idTrabajo === 'string' ? programacion.idTrabajo.toLowerCase() : null)
  @ValidateNested({ each: true }) @Type(() => CrearProgramacionDto)
  programaciones!: CrearProgramacionDto[];
}
