import { Logger } from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { RevisionesCohortesService } from './revisiones-cohortes.service';

describe('RevisionesCohortesService', () => {
  afterEach(() => jest.restoreAllMocks());

  it('registra el SQLSTATE de un fallo al guardar un listado sin exponer el mensaje SQL', async () => {
    const errorPostgres = Object.assign(new Error('valor sensible de la fila'), { code: '22001' });
    const errorConsulta = new QueryFailedError('INSERT INTO tabla_privada', [], errorPostgres);
    const datos = new DataSource({
      type: 'postgres', host: '127.0.0.1', username: 'test', password: 'test', database: 'test',
    });
    jest.spyOn(datos, 'query').mockRejectedValue(errorConsulta);
    const registrarError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const servicio = new RevisionesCohortesService(datos);

    await expect(servicio.guardarListado('TI', {
      nombre: 'matriculados.xlsx', registros: [], version: 0,
    }, 'usuario')).rejects.toBe(errorConsulta);

    expect(registrarError).toHaveBeenCalledWith('Error SQL en RevisionesCohortesService (SQLSTATE 22001).');
    expect(registrarError).not.toHaveBeenCalledWith(expect.stringContaining('sensible'));
  });

  it('tipa los parámetros del guardado para evitar inferencias ambiguas de PostgreSQL', async () => {
    const datos = new DataSource({
      type: 'postgres', host: '127.0.0.1', username: 'test', password: 'test', database: 'test',
    });
    const consulta = jest.spyOn(datos, 'query').mockResolvedValue([{
      nombre: 'matriculados.xlsx', registros: [], version: 1,
    }]);
    const servicio = new RevisionesCohortesService(datos);

    await servicio.guardarListado('TI', {
      nombre: 'matriculados.xlsx', registros: [], version: 0,
    }, 'usuario');

    const [sql, parametros] = consulta.mock.calls[0];
    expect(sql).toContain('SELECT $1::varchar(30), $2::integer + 1, $3::varchar(255), $4::jsonb, $5::varchar(255)');
    expect(sql).toContain('WHERE carrera = $1::varchar(30)');
    expect(parametros).toEqual(['TI', 0, 'matriculados.xlsx', '[]', 'usuario']);
  });
});
