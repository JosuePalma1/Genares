import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { EtapaEvaluacion, AlcanceEtapaRubrica } from '../../../../common/domain/enums-dominio';
import { VersionRubrica } from './version-rubrica.entity';

@Entity({ schema: 's4', name: 'etapas_rubrica' })
@Index('uq_etapas_rubrica_version_code', ['rubricVersion', 'codigo'], { unique: true, where: '"estado_registro" = 1' })
@Index('uq_etapas_rubrica_version_order', ['rubricVersion', 'orden'], { unique: true, where: '"estado_registro" = 1' })
export class EtapaRubrica {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @ManyToOne(() => VersionRubrica, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_version_rubrica' })
  rubricVersion!: VersionRubrica;

  // PERSONALIZADA identifica etapas configurables nuevas; los valores antiguos se conservan.
  @Column({ type: 'enum', enum: EtapaEvaluacion, enumName: 'etapa_evaluacion_enum' })
  kind!: EtapaEvaluacion;

  @Column({ type: 'enum', enum: AlcanceEtapaRubrica, enumName: 'alcance_etapa_rubrica_enum' })
  scope!: AlcanceEtapaRubrica;

  @Column({ type: 'varchar', length: 40 })
  codigo!: string;

  @Column({ type: 'varchar', length: 220 })
  nombre!: string;

  @Column({ type: 'text', nullable: true })
  descripcion!: string | null;

  @Column({ name: 'titulo_presentacion', type: 'text', nullable: true })
  tituloPresentacion?: string | null;

  @Column({ name: 'etiqueta_parte', type: 'text', nullable: true })
  etiquetaParte?: string | null;


  @Column({ name: 'calificacion_maxima', type: 'numeric', precision: 5, scale: 2 })
  calificacionMaxima!: string;

  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  porcentaje!: string | null;

  @Column({ type: 'smallint' })
  orden!: number;

  @Column({ name: 'estado_registro', type: 'smallint', default: 1 })
  estadoRegistro!: 0 | 1;

  @Column({ name: 'creado_por', type: 'varchar', length: 255, nullable: true })
  creadoPor!: string | null;

  @Column({ name: 'actualizado_por', type: 'varchar', length: 255, nullable: true })
  actualizadoPor!: string | null;

  @Column({ name: 'actualizado_en', type: 'timestamptz', nullable: true })
  actualizadoEn!: Date | null;
}
