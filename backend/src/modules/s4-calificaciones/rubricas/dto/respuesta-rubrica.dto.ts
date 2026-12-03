import {
  AlcanceEtapaRubrica,
  EstadoVersionRubrica,
  EtapaEvaluacion,
} from '../../../../common/domain/enums-dominio';

export interface ModalidadRubricaDto {
  id: string;
  codigo: string;
  nombre: string;
}

export interface PeriodoRubricaCatalogoDto {
  id: string;
  codigo: string;
}

export interface CatalogosRubricaDto {
  modalidades: ModalidadRubricaDto[];
  periodos: PeriodoRubricaCatalogoDto[];
}

export interface PeriodoRubricaDto {
  id: string;
  codigo: string;
}

export interface VersionRubricaResumenDto {
  encabezadoInstitucional?: string | null;
  subtituloModalidad?: string | null;
  escalaFinal: number;
  id: string;
  version: string;
  revision: number;
  estado: EstadoVersionRubrica;
  estadoRegistro: 0 | 1;
  periodo: PeriodoRubricaDto;
  activadaEn: string | null;
  creadaEn: string;
}

export interface RubricaListadoDto {
  id: string;
  nombre: string;
  descripcion: string | null;
  estadoRegistro: 0 | 1;
  modalidad: ModalidadRubricaDto;
  versiones: VersionRubricaResumenDto[];
}

export interface IndicadorRubricaDto {
  id: string;
  label: string;
  descripcion: string | null;
  calificacionMaxima: string;
  orden: number;
  estadoRegistro: 0 | 1;
}

export interface CategoriaRubricaDto {
  id: string;
  codigo: string;
  nombre: string;
  calificacionMaxima: string;
  orden: number;
  estadoRegistro: 0 | 1;
  indicadores: IndicadorRubricaDto[];
}

export interface EtapaRubricaDto {
  tituloPresentacion?: string | null;
  etiquetaParte?: string | null;
  id: string;
  tipo: EtapaEvaluacion;
  alcance: AlcanceEtapaRubrica;
  codigo: string;
  nombre: string;
  descripcion: string | null;
  calificacionMaxima: string;
  porcentaje: string | null;
  orden: number;
  estadoRegistro: 0 | 1;
  categorias: CategoriaRubricaDto[];
}

export interface VersionRubricaDetalleDto extends VersionRubricaResumenDto {
  etapas: EtapaRubricaDto[];
}

export interface CarreraVersionRubricaDto {
  id: string;
  codigo: string;
  nombre: string;
  vigente: boolean;
  estadoRegistro: 0 | 1;
}

export interface VersionRubricaCatalogoDto extends VersionRubricaDetalleDto {
  carreras: CarreraVersionRubricaDto[];
}

export interface VersionRubricaCompletaDto extends VersionRubricaDetalleDto {
  rubrica: {
    id: string;
    nombre: string;
    descripcion: string | null;
    modalidad: ModalidadRubricaDto;
  };
  carreras: CarreraVersionRubricaDto[];
}

export interface VersionesRubricaDto {
  rubricaId: string;
  versiones: VersionRubricaCatalogoDto[];
}

export interface ActivacionVersionRubricaDto {
  activada: VersionRubricaResumenDto;
  archivada: VersionRubricaResumenDto | null;
}
