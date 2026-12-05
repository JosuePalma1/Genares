import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PaginaDetalleTrabajoApi, PaginaTrabajosApi, PaginaTribunalTrabajoApi } from './PaginaTrabajosApi';
import { usarPaginaTrabajosApi, usarTrabajoApi } from '../hooks/usarTrabajosApi';
import { usarEvaluacionesTrabajoApi } from '../hooks/usarEvaluacionesApi';
import { ErrorConexionApi } from '../services/clienteHttp';
import { filtrarTrabajosApi } from '../../domain/filtrarTrabajosApi';

vi.mock('../hooks/usarTrabajosApi', () => ({
  usarTrabajosApi: vi.fn(),
  usarTrabajoApi: vi.fn(),
  usarPaginaTrabajosApi: vi.fn(),
}));
vi.mock('../hooks/usarEvaluacionesApi', () => ({
  usarEvaluacionesTrabajoApi: vi.fn(),
}));

const trabajoId = '11000000-0000-4000-8000-000000000001';
const estudianteId = '22000000-0000-4000-8000-000000000001';
const trabajo = {
  id: trabajoId, codigo: 'DEV-TI-001', titulo: 'Sistema de prueba', estado: 'TRIBUNAL_ASIGNADO',
  idCarrera: '33000000-0000-4000-8000-000000000001', codigoCarrera: 'TI', carrera: 'Tecnologías de la Información',
  idPeriodo: '44000000-0000-4000-8000-000000000001', periodo: '2026-2',
  idModalidad: '55000000-0000-4000-8000-000000000001', codigoModalidad: 'PI', modalidad: 'Proyecto Integrador',
  idVersionRubrica: '66000000-0000-4000-8000-000000000001', versionRubrica: '10.9B-1', estadoVersionRubrica: 'ACTIVA', rubrica: 'Rúbrica TI',
  estudiantes: [{ id: estudianteId, nombres: 'Andrea', apellidos: 'Vera', ordenAutoria: 1 }],
  tutores: [], estadoTribunal: 'CONFIRMADO', tribunalConfirmadoEn: '2026-01-02T00:00:00.000Z',
  miembrosTribunal: [{ idMiembroTribunal: '77000000-0000-4000-8000-000000000001', posicion: 1, nombres: 'Jurado', apellidos: 'Uno' }],
  escritasCerradas: 2,
  sesiones: [
    { id: '88000000-0000-4000-8000-000000000001', fecha: '2026-12-15', inicio: '09:00', fin: '10:00', sala: 'DEV-AULA-101', duracionEstimadaMinutos: 60, creadoEn: '2026-11-01T09:00:00.000Z', actualizadoEn: '2026-11-01T09:00:00.000Z', inicioRealEn: null, finalizacionRealEn: null, participantes: [estudianteId], tipo: 'CONJUNTA', estado: 'PROGRAMADA', cantidadParticipantes: 1 },
  ],
  programacion: null,
};

function paginaDe(trabajos, paginacion = { pagina: 1, limite: 25, total: trabajos.length, paginas: 1 }) {
  return {
    estado: 'listo', actualizando: false, trabajos, paginacion, error: null, recargar: vi.fn(),
    filtros: {
      periodo: '2026-2', estados: ['TRIBUNAL_ASIGNADO'],
      periodos: [{ codigo: '2026-2', nombre: null, activo: true }, { codigo: '2026-1', nombre: null, activo: false }],
      modalidades: [{ codigo: 'PI', nombre: 'Proyecto integrador' }, { codigo: 'EX', nombre: 'Examen complexivo' }],
      tutores: [{ id: '41000000-0000-4000-8000-000000000001', nombre: 'Lucía Vera' }],
    },
  };
}

function renderEnRuta(path, element) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <Routes><Route path="/trabajos/:idTrabajo" element={element} /></Routes>
    </MemoryRouter>,
  );
}

describe('recorrido API de trabajos', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usarPaginaTrabajosApi.mockReturnValue(paginaDe([trabajo]));
    usarTrabajoApi.mockReturnValue({ estado: 'listo', trabajo, recargar: vi.fn() });
    usarEvaluacionesTrabajoApi.mockReturnValue({
      estado: 'listo', recargar: vi.fn(),
      consolidacion: { estudiantes: [{ estudiante: { id: estudianteId }, etapas: [] }] },
    });
  });

  it('muestra solo el expediente recibido por el listado API', () => {
    const html = renderToStaticMarkup(<MemoryRouter><PaginaTrabajosApi /></MemoryRouter>);
    expect(html).toContain('DEV-TI-001');
    expect(html).toContain('Andrea Vera');
    expect(html).toContain('Tribunal asignado');
    expect(html).not.toContain('Estado: 1 · visible');
    expect(html).toContain('id="trabajos-api-listado">Expedientes</h2>');
    const encabezado = html.match(/<header class="trabajo-list-encabezado">[\s\S]*?<\/header>/)?.[0];
    expect(encabezado).toContain(trabajo.titulo);
    expect(encabezado).toContain('Tribunal asignado');
    expect(encabezado).toContain('badge-progress');
    expect(html).not.toContain('trabajo-184');
    expect(html).toContain(`/trabajos/${trabajoId}`);
  });

  it('mantiene la búsqueda general y muestra el catálogo de modalidades y el selector de tutores', () => {
    const html = renderToStaticMarkup(<MemoryRouter><PaginaTrabajosApi /></MemoryRouter>);
    const cabecera = html.match(/<header class="trabajos-api-cabecera"[^>]*>[\s\S]*?<\/header>/)?.[0];
    expect(cabecera).toContain('<label for="trabajos-api-busqueda">Buscar trabajo, estudiante, tutor o evaluador</label>');
    expect(cabecera).toContain('placeholder="Código, título, carrera o nombre"');
    expect(cabecera).toContain('id="trabajos-api-busqueda"');
    expect(cabecera).toContain('Actualizar');
    expect(html).not.toMatch(/id="trabajos-api-(tribunal|estudiante|tema)"/);
    expect(html).toContain('role="combobox"');
    expect(html).toContain('placeholder="Todos"');
    expect(html).toContain('<option value="EX">Examen complexivo</option>');
    expect(html).toContain('Actualizar');
    expect(html).toContain('Evaluaciones escritas cerradas');
    expect(html).toContain('Sesiones');
  });

  it('envía el tutor seleccionado y omite los filtros retirados', () => {
    const tutor = '41000000-0000-4000-8000-000000000001';
    const ruta = `/trabajos?tribunal=con&estudiante=Ana&tema=Proyecto&tutor=${tutor}`;
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[ruta]}><PaginaTrabajosApi /></MemoryRouter>);
    expect(usarPaginaTrabajosApi).toHaveBeenCalledWith({ pagina: 1, limite: 25, tutor });
    expect(html).toContain('value="Lucía Vera"');
  });

  it('carga los filtros y la página desde la URL y conserva ese origen al abrir el expediente', () => {
    const ruta = '/trabajos?buscar=Andrea&periodo=TODOS&carrera=TI&pagina=2';
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={[ruta]}><PaginaTrabajosApi /></MemoryRouter>);
    expect(usarPaginaTrabajosApi).toHaveBeenCalledWith({ pagina: 2, limite: 25, periodo: 'TODOS', buscar: 'Andrea', carrera: 'TI' });
    expect(html).not.toContain('Más filtros');
    expect(html).toContain('id="trabajos-api-filtros">Filtros</h2>');
    expect(html).toMatch(/<a[^>]*rel="opener"[^>]*vista=independiente[^>]*target="_blank"/);
    expect(html).toContain('vista=independiente');
    expect(html).toContain(encodeURIComponent(ruta).replaceAll('%20', '+'));
    expect(html).not.toContain('Alcance institucional');
  });

  it('pide al servidor la primera página del período actual', () => {
    const html = renderToStaticMarkup(<MemoryRouter><PaginaTrabajosApi /></MemoryRouter>);
    expect(usarPaginaTrabajosApi).toHaveBeenCalledWith({ pagina: 1, limite: 25 });
    expect(html).toContain('1 trabajo</span>');
    expect(html).toContain('<option value="2026-2" selected="">2026-2 (actual)</option>');
    expect(html).toContain('<option value="TODOS">Todos</option>');
    expect(html).not.toContain('Páginas de trabajos');
  });

  it('muestra el paginador cuando el servidor informa varias páginas', () => {
    usarPaginaTrabajosApi.mockReturnValue(paginaDe([trabajo], { pagina: 2, limite: 25, total: 60, paginas: 3 }));
    const html = renderToStaticMarkup(<MemoryRouter><PaginaTrabajosApi /></MemoryRouter>);
    expect(html).toContain('aria-label="Páginas de trabajos"');
    expect(html).toContain('26–50 de 60');
    expect(html).toContain('60 trabajos</span>');
  });

  it('busca evaluadores y filtra por existencia de tribunal', () => {
    const sinTribunal = { ...trabajo, id: '11000000-0000-4000-8000-000000000002', miembrosTribunal: [] };
    expect(filtrarTrabajosApi([trabajo, sinTribunal], { busqueda: 'Jurado Uno', tribunal: 'con-tribunal' }))
      .toEqual([trabajo]);
    expect(filtrarTrabajosApi([trabajo, sinTribunal], { tribunal: 'sin-tribunal' }))
      .toEqual([sinTribunal]);
  });

  it('presenta el fallo API como error recuperable sin un estado vacío de trabajos', () => {
    usarPaginaTrabajosApi.mockReturnValue({
      estado: 'error', trabajos: [], paginacion: null, filtros: null, error: new ErrorConexionApi(), recargar: vi.fn(),
    });
    const html = renderToStaticMarkup(<MemoryRouter><PaginaTrabajosApi /></MemoryRouter>);
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(html).toContain('No se pudieron consultar los trabajos');
    expect(html).toContain('No fue posible completar la consulta');
    expect(html).toContain('Reintentar');
    expect(html).not.toContain('No hay trabajos registrados');
    expect(html).not.toContain('empty-estado');
  });

  it('enlaza la evaluación, las secciones del expediente y su rúbrica en blanco', () => {
    const html = renderEnRuta(`/trabajos/${trabajoId}`, <PaginaDetalleTrabajoApi />);
    const encabezado = html.match(/<header class="content-header page-header">[\s\S]*?<\/header>/)?.[0];
    expect(encabezado).not.toContain('Migas de pan');
    expect(encabezado).not.toContain('Expediente académico');
    expect(encabezado).not.toContain('Estado: 1 · visible');
    expect(encabezado).not.toContain('badge-progress');
    expect(encabezado).not.toContain('Consultar tribunal');
    expect(encabezado).not.toContain(`/trabajos/${trabajoId}/tribunal`);
    expect(html).toContain(`/evaluaciones/${trabajoId}/escrita`);
    expect(html).toContain(`/resultados/${trabajoId}/${estudianteId}`);
    expect(html).not.toContain(`/documentos?trabajoId=${trabajoId}`);
    expect(html).not.toContain(`/trabajos/${trabajoId}/tribunal`);
    expect(html).toContain('Jurado Uno');
    const avance = html.match(/<section[^>]*class="card trabajo-progress trabajo-progress-api"[\s\S]*?<\/section>/)?.[0];
    const miembros = html.match(/<section[^>]*aria-labelledby="trabajo-api-tribunal"[\s\S]*?<\/section>/)?.[0];
    expect(avance).not.toContain('Jurado Uno');
    expect(avance).not.toContain('0 registros');
    expect(miembros).toContain('0 registros');
    expect(miembros).toContain('0 cerradas · 0 borradores registrados');
    expect(html).toContain('Ver rúbrica PDF de Andrea Vera · Jurado Uno');
    const identificacion = html.match(/<section[^>]*aria-labelledby="trabajo-api-identificacion"[\s\S]*?<\/section>/)?.[0];
    const estudiantes = html.match(/<section[^>]*aria-labelledby="trabajo-api-participantes"[\s\S]*?<\/section>/)?.[0];
    expect(estudiantes).toContain('trabajo-estudiante-identidad');
    expect(estudiantes).toContain('rubricas-pdf-encabezado');
    expect(identificacion).toContain('Tutores registrados');
    expect(identificacion).toContain('No hay tutor registrado.');
    expect(estudiantes).toContain('Consultar acta');
    expect(estudiantes).toMatch(/<button[^>]*aria-haspopup="dialog"[^>]*aria-label="Ver resultado de Andrea Vera"[^>]*>Ver resultado<\/button>/);
    const resumen = html.match(/<section[^>]*aria-label="Resumen del expediente"[\s\S]*?<\/section>/)?.[0];
    expect(resumen).toMatch(/<button[^>]*aria-controls="trabajo-api-seccion-estudiantes"[^>]*>[\s\S]*?Estudiantes[\s\S]*?<\/button>/);
    expect(resumen).toMatch(/<button[^>]*aria-controls="trabajo-api-seccion-tribunal"[^>]*>[\s\S]*?Tribunal confirmado[\s\S]*?<\/button>/);
    expect(resumen).toContain('aria-label="Abrir rúbrica en blanco');
    expect(estudiantes).not.toContain('Tutores registrados');
  });

  it('enlaza solo la rubrica cerrada con la etapa y el evaluador en modo consulta', () => {
    const evaluador = trabajo.miembrosTribunal[0].idMiembroTribunal;
    usarEvaluacionesTrabajoApi.mockReturnValue({
      estado: 'listo',
      consolidacion: { estudiantes: [{
        estudiante: trabajo.estudiantes[0],
        etapas: [{ id: 'etapa-escrita', orden: 1, nombre: 'Escrita', tipo: 'ESCRITA', alcance: 'TRABAJO_COMPARTIDO',
          estado: 'EN_PROGRESO', evaluaciones: [
            { id: 'cerrada', estado: 'CERRADA', idMiembroTribunal: evaluador },
            { id: 'borrador', estado: 'BORRADOR', idMiembroTribunal: 'otro-evaluador' },
          ] }],
      }] },
    });
    const html = renderEnRuta(`/trabajos/${trabajoId}`, <PaginaDetalleTrabajoApi />);
    expect(html).toContain(`/evaluaciones/${trabajoId}/escrita?etapa=etapa-escrita&amp;evaluador=${evaluador}&amp;vista=independiente&amp;modo=consulta`);
    expect(html).not.toContain('evaluador=otro-evaluador');
  });

  it.each([
    ['sin sesión', [], false, true, false],
    ['con sesión cancelada', [{ estado: 'CANCELADA' }], false, true, false],
    ['con sesión vigente', [{ estado: 'PROGRAMADA' }], false, true, true],
    ['con sesiones duplicadas', [{ estado: 'PROGRAMADA' }, { estado: 'PROGRAMADA' }], true, true, false],
    ['con excepción habilitada', [], true, true, true],
    ['sin etapa oral en la rúbrica', [{ estado: 'PROGRAMADA' }], false, false, false],
  ])('muestra un único acceso a la evaluación habilitada de la bina (%s)', (_caso, sesiones, oralSinSesion, tieneEtapaOral, habilitada) => {
    const estudiantes = [...trabajo.estudiantes, { id: '22000000-0000-4000-8000-000000000002', nombres: 'Daniel', apellidos: 'Vera', ordenAutoria: 2 }];
    const etapas = tieneEtapaOral
      ? [{ id: 'oral', nombre: 'Sustentación', tipo: 'ORAL', alcance: 'ESTUDIANTE_INDIVIDUAL', estado: 'PENDIENTE', evaluaciones: [] }]
      : [];
    usarTrabajoApi.mockReturnValue({
      estado: 'listo',
      trabajo: { ...trabajo, estudiantes, oralSinSesion, sesiones: sesiones.map((sesion) => ({
        ...sesion, participantes: estudiantes.map(({ id }) => id),
      })) },
    });
    usarEvaluacionesTrabajoApi.mockReturnValue({
      estado: 'listo',
      consolidacion: { estudiantes: estudiantes.map((estudiante) => ({ estudiante, etapas })) },
    });

    const html = renderEnRuta(`/trabajos/${trabajoId}`, <PaginaDetalleTrabajoApi />);
    const enlaces = [...html.matchAll(new RegExp(`<a[^>]*href="(/evaluaciones/${trabajoId}[^"]*)"[^>]*>(.*?)</a>`, 'g'))];
    expect(enlaces).toHaveLength(1);
    expect(enlaces[0][1]).toBe(`/evaluaciones/${trabajoId}${habilitada ? '' : '/escrita'}?vista=independiente&amp;volver=%2Ftrabajos`);
    expect(enlaces[0][2]).toContain(habilitada ? 'Evaluación oral' : 'Evaluación escrita');
  });

  it.each(['', '?vista=independiente'])('agrupa Volver y la evaluación en la barra del expediente (%s)', (vista) => {
    const html = renderEnRuta(`/trabajos/${trabajoId}${vista}`, <PaginaDetalleTrabajoApi />);
    const barra = html.match(/<div class="trabajo-detalle-retorno"[^>]*>[\s\S]*?<\/div>/)?.[0];
    expect(barra).toContain('Volver</button>');
    expect(barra).toContain('Evaluación escrita</a>');
  });

  it('conserva la URL filtrada del cronograma al abrir la evaluación desde un expediente independiente', () => {
    const volver = '/cronograma?buscar=Andrea&rango=SEMANA&orden=DESC&pagina=2';
    const parametros = new URLSearchParams({ vista: 'independiente', volver });
    const html = renderEnRuta(`/trabajos/${trabajoId}?${parametros}`, <PaginaDetalleTrabajoApi />);
    expect(html).toContain(`/evaluaciones/${trabajoId}/escrita?vista=independiente&amp;${new URLSearchParams({ volver })}`);
  });

  it('muestra el estado calculado de cada estudiante en el expediente (RF-22)', () => {
    usarTrabajoApi.mockReturnValue({
      estado: 'listo', recargar: vi.fn(),
      trabajo: { ...trabajo, estado: 'SUSTENTACION_PROGRAMADA', estadosEstudiantes: [{ idEstudiante: estudianteId, estado: 'SUSTENTACION_PENDIENTE' }] },
    });
    const html = renderEnRuta(`/trabajos/${trabajoId}`, <PaginaDetalleTrabajoApi />);
    expect(html).toContain('Autoría 1');
    expect(html).toMatch(/badge-pending[^>]*>Sustentación pendiente<\/span>/);
  });

  it('presenta el tribunal como consulta y no como formulario de asignación', () => {
    const html = renderEnRuta(`/trabajos/${trabajoId}`, <PaginaTribunalTrabajoApi />);
    expect(html).toContain('Consulta de asignación');
    expect(html).toContain('GENARES muestra la relación recibida del sistema responsable');
    expect(html).not.toContain('Confirmar asignación');
  });
});
