import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from './app.module';
import { configurarAplicacionApi } from './common/api/configurar-api';
import { instalarIdentidadDesarrolloLocal } from './common/api/identidad-desarrollo-local';

async function iniciarAplicacion(): Promise<void> {
  const aplicacion = await NestFactory.create<NestExpressApplication>(AppModule);
  const { json } = require('express') as { json: (opciones: { limit: string }) => (...argumentos: unknown[]) => void };
  const procesarListado = json({ limit: '22mb' });
  // Nest identifica su lector JSON por nombre. El lector de archivos solo cubre esta ruta.
  aplicacion.use('/api/v1/seguimiento/cohortes/revisiones/listados',
    (...argumentos: unknown[]) => procesarListado(...argumentos));
  aplicacion.enableShutdownHooks();
  configurarAplicacionApi(aplicacion);
  await instalarIdentidadDesarrolloLocal(aplicacion, process.env, async () => {
    const dataSource = aplicacion.get(DataSource);
    const [fila] = await dataSource.query(`
      SELECT
        current_database() AS nombre,
        host(inet_server_addr()) AS direccion,
        inet_server_port() AS puerto,
        shobj_description(base.oid, 'pg_database') AS marca
      FROM pg_database base
      WHERE base.datname = current_database()
    `);
    if (!fila) throw new Error('No se pudo comprobar la base PostgreSQL activa.');
    return fila;
  });

  const puerto = Number(process.env.PORT ?? 3001);
  if (process.env.NODE_ENV === 'development') {
    await aplicacion.listen(puerto, '127.0.0.1');
  } else {
    await aplicacion.listen(puerto);
  }
}

void iniciarAplicacion();
