import { ForbiddenException } from '@nestjs/common';
import { SolicitudConIdentidad } from '../../../common/api/identidad-api';
import { RevisionesCohortesController } from './revisiones-cohortes.controller';
import { RevisionCohortes, RevisionesCohortesService } from './revisiones-cohortes.service';

const solicitud = (rol: string, carreras: string[] | null): SolicitudConIdentidad => ({
  identidadApi: { tipo: 'DEMOSTRACION', sujeto: 'usuario-pruebas', rol, capacidades: ['trabajos:leer'], alcance: { carreras, soloTribunal: false } },
});

describe('revisiones de cohortes de TI', () => {
  const servicio = {
    consultar: jest.fn(), guardar: jest.fn(), listado: jest.fn(),
    carreras: jest.fn().mockResolvedValue([{ codigo: 'TI', nombre: 'TI' }, { codigo: 'SOFT', nombre: 'Software' }]),
  };
  const controlador = new RevisionesCohortesController(servicio as unknown as RevisionesCohortesService);
  const datos: RevisionCohortes = { cedula: '0123450001', periodoIngreso: '2019-2', tipoIngreso: 'regular', version: 0 };

  it('permite la consulta a Coordinación de TI pero no a Software', () => {
    controlador.consultar({ cedulas: [datos.cedula] }, solicitud('COORDINACION', ['DEV-TI']));
    expect(servicio.consultar).toHaveBeenCalledWith([datos.cedula]);
    expect(() => controlador.consultar({ cedulas: [datos.cedula] }, solicitud('COORDINACION', ['DEV-SOFT'])))
      .toThrow(ForbiddenException);
  });

  it('solo guarda como Secretaría de TI o Superusuario y toma el actor de la identidad', () => {
    expect(() => controlador.guardar(datos, solicitud('COORDINACION', ['TI']))).toThrow(ForbiddenException);
    controlador.guardar(datos, solicitud('SECRETARIA', ['TI']));
    controlador.guardar(datos, solicitud('SUPERUSUARIO', null));
    expect(servicio.guardar).toHaveBeenLastCalledWith(datos, 'usuario-pruebas');
    expect(servicio.guardar).toHaveBeenCalledTimes(2);
  });

  it('muestra y consulta el listado solo para las carreras autorizadas', async () => {
    const coordinacion = solicitud('COORDINACION', ['SOFT']);
    await expect(controlador.carreras(coordinacion)).resolves.toEqual([{ codigo: 'SOFT', nombre: 'Software' }]);
    await expect(controlador.listado('TI', coordinacion)).rejects.toThrow(ForbiddenException);
    await controlador.listado('SOFT', coordinacion);
    expect(servicio.listado).toHaveBeenCalledWith('SOFT');
  });

  it('la integración local usa sus capacidades existentes y limita la escritura', () => {
    const local: SolicitudConIdentidad = {
      identidadApi: { tipo: 'DESARROLLO_LOCAL', sujeto: 'local', capacidades: ['evaluaciones:leer'] },
    };
    expect(controlador.capacidades(local)).toEqual({ puedeRevisar: false });
    expect(() => controlador.guardar(datos, local)).toThrow(ForbiddenException);
    const localAdmin: SolicitudConIdentidad = {
      identidadApi: { tipo: 'DESARROLLO_LOCAL', sujeto: 'local', capacidades: ['evaluaciones:leer', 'configuracion-academica:administrar'] },
    };
    expect(controlador.capacidades(localAdmin)).toEqual({ puedeRevisar: true });
  });
});
