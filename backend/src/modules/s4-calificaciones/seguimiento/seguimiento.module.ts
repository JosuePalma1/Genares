import { Module } from '@nestjs/common';
import { SeguimientoController } from './seguimiento.controller';
import { SeguimientoService } from './seguimiento.service';
import { RevisionesCohortesController } from './revisiones-cohortes.controller';
import { RevisionesCohortesService } from './revisiones-cohortes.service';

@Module({
  controllers: [SeguimientoController, RevisionesCohortesController],
  providers: [SeguimientoService, RevisionesCohortesService],
})
export class SeguimientoModule {}
