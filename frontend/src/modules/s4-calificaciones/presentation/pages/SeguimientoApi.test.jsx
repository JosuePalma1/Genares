import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { usarActasPaginadasApi, usarResumenSeguimientoApi, usarSeguimientoTrabajosApi } from '../hooks/usarSeguimientoApi';
import { usarPaginaTrabajosApi } from '../hooks/usarTrabajosApi';
import { usarAuditoriaApi } from '../hooks/usarAuditoriaApi';
import {
  AuditoriaCambios, CoordinacionSeguimientoApi, ConsultaSeguimientoApi, DashboardSeguimientoApi, SecretariaSeguimientoApi, periodoParaActas,
} from './SeguimientoApi';

vi.mock('../hooks/usarSeguimientoApi', () => ({
  usarSeguimientoTrabajosApi: vi.fn(), usarResumenSeguimientoApi: vi.fn(), usarActasPaginadasApi: vi.fn(),
}));
vi.mock('../hooks/usarTrabajosApi', () => ({ usarPaginaTrabajosApi: vi.fn() }));
vi.mock('../hooks/usarAuditoriaApi', () => ({ usarAuditoriaApi: vi.fn() }));
vi.mock('../hooks/usarCarrerasApi', () => ({
  usarCarrerasApi: () => ({
    estado: 'listo',
    carreras: [
      { id: 'c-ti', codigo: 'TI', nombre: 'Tecnologías de la Información', estaActivo: true },
      { id: 'c-soft', codigo: 'SOFT', nombre: 'Ingeniería en Software', estaActivo: true },
      { id: 'c-red', codigo: 'RED', nombre: 'Redes', estaActivo: true },
    ],
    error: null,
    recargar: vi.fn(),
  }),
}));

const ids = {
  ti: '11111111-1111-4111-8111-111111111111',
  soft: '22222222-2222-4222-8222-222222222222',
  andrea: '33333333-3333-4333-8333-333333333333',
  mateo: '44444444-4444-4444-8444-444444444444',
  sofia: '55555555-5555-4555-8555-555555555555',
};

const trabajoTi = {
  id: ids.ti, codigo: 'DEV-TI-001', titulo: 'Sistema de laboratorio', estado: 'EVALUACION_COMPLETADA',
  idCarrera: '61111111-1111-4111-8111-111111111111', codigoCarrera: 'TI', carrera: 'Tecnologías de la Información',
  idPeriodo: '71111111-1111-4111-8111-111111111111', periodo: '2026-2',
  idModalidad: '81111111-1111-4111-8111-111111111111', codigoModalidad: 'PI', modalidad: 'Proyecto Integrador',
  idVersionRubrica: '91111111-1111-4111-8111-111111111111', versionRubrica: '1', rubrica: 'Integral', estadoVersionRubrica: 'ACTIVA',
  estudiantes: [
    { id: ids.andrea, nombres: 'Andrea', apellidos: 'Mendoza', ordenAutoria: 1 },
    { id: ids.mateo, nombres: 'Mateo', apellidos: 'Alcívar', ordenAutoria: 2 },
  ],
  tutores: [{ idAsignacion: 'a1111111-1111-4111-8111-111111111111', idDocente: 'a2111111-1111-4111-8111-111111111111', nombres: 'Ana', apellidos: 'Pérez', carrera: 'TI', asignadoEn: '2026-01-01', finalizadoEn: null }],
  estadoTribunal: 'CONFIRMADO', tribunalConfirmadoEn: '2026-01-02',
  miembrosTribunal: [
    { idMiembroTribunal: 'a3111111-1111-4111-8111-111111111111', posicion: 1, nombres: 'María', apellidos: 'López' },
    { idMiembroTribunal: 'a4111111-1111-4111-8111-111111111111', posicion: 2, nombres: 'José', apellidos: 'Mora' },
  ],
  programacion: { id: 'a5111111-1111-4111-8111-111111111111', fechaProgramada: '2026-10-28', horaProgramada: '09:00', sala: 'A-1', duracionEstimadaMinutos: 90, estado: 'PROGRAMADA' },
};

const trabajoSoft = {
  ...trabajoTi,
  id: ids.soft,
  codigo: 'DEV-SOFT-001',
  titulo: 'Aplicación móvil',
  estado: 'REGISTRADO',
  codigoCarrera: 'SOFT',
  carrera: 'Ingeniería en Software',
  periodo: '2026-1',
  estudiantes: [{ id: ids.sofia, nombres: 'Sofía', apellidos: 'Vera', ordenAutoria: 1 }],
  tutores: [],
  miembrosTribunal: [],
  estadoTribunal: 'BORRADOR',
  programacion: null,
};

const consolidacion = {
  [ids.ti]: {
    estado: 'listo',
    datos: {
      trabajoId: ids.ti,
      estudiantes: [
        { estudiante: { id: ids.andrea, nombres: 'Andrea', apellidos: 'Mendoza' }, estado: 'RESULTADO_COMPLETO', resultadoFinal: { calificacion: '9.00', calificacionMaxima: '10.00' }, etapas: [] },
        { estudiante: { id: ids.mateo, nombres: 'Mateo', apellidos: 'Alcívar' }, estado: 'EVALUACIONES_CERRADAS_INCOMPLETAS', resultadoFinal: null, etapas: [{ nombre: 'Oral', evaluadoresPendientes: [{ posicion: 2, causa: 'SIN_EVALUACION' }] }] },
      ],
    },
  },
};

const recargar = vi.fn();
const periodos = [{ codigo: '2026-2', nombre: null, activo: true }, { codigo: '2026-1', nombre: null, activo: false }];
const paginaBase = (paginacion = { pagina: 1, limite: 25, total: 2, paginas: 1 }) => ({
  estado: 'listo', actualizando: false, trabajos: [trabajoTi, trabajoSoft], paginacion, error: null, recargar,
  filtros: { periodo: '2026-2', periodos, estados: ['EVALUACION_COMPLETADA', 'REGISTRADO'] },
  consolidaciones: { estado: 'listo', datos: consolidacion, error: null },
});
const resumenBase = () => ({
  estado: 'listo', actualizando: false, error: null, recargar,
  datos: {
    periodo: '2026-2', periodos,
    trabajos: { total: 2, porCarrera: [{ codigo: 'TI', cantidad: 1 }, { codigo: 'SOFT', cantidad: 1 }], porEstado: [{ estado: 'EVALUACION_COMPLETADA', cantidad: 1 }, { estado: 'REGISTRADO', cantidad: 1 }] },
    programaciones: 0, actas: 1,
    resultados: { estado: 'listo', completos: 1, trabajosConsultados: 1, trabajosConError: 0 },
  },
});
const actasBase = () => ({
  estado: 'listo', error: null, recargar, paginacion: { pagina: 1, limite: 10, total: 1, paginas: 1 },
  datos: [{ id: 'b1111111-1111-4111-8111-111111111111', numero: '001-2026-2-TI', estudiante: 'Andrea Mendoza', carrera: 'TI', periodo: '2026-2', notaFinal: '9.00', generadoEn: '2026-10-24' }],
});

function renderizar(elemento) {
  return renderToStaticMarkup(<MemoryRouter>{elemento}</MemoryRouter>);
}

describe('pantallas de seguimiento integradas con la API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    usarSeguimientoTrabajosApi.mockReturnValue(paginaBase());
    usarPaginaTrabajosApi.mockReturnValue(paginaBase());
    usarResumenSeguimientoApi.mockReturnValue(resumenBase());
    usarActasPaginadasApi.mockReturnValue(actasBase());
    usarAuditoriaApi.mockReturnValue({ estado: 'listo', elementos: [], siguienteCursor: null, recargar: vi.fn(), cargarMas: vi.fn() });
  });

  it('Dashboard muestra el resumen y el calendario sin cargar un listado de expedientes', () => {
    const html = renderizar(<DashboardSeguimientoApi />);
    expect(html).toContain('id="dashboard-api-total">Resumen del período</h1>');
    expect(html).not.toContain('Indicadores del avance de los expedientes académicos.');
    expect(html).not.toContain('>Dashboard<');
    expect(html).not.toContain('Expedientes académicos');
    expect(html).toContain('No hay programaciones registradas');
    const agenda = html.match(/<section[^>]*aria-labelledby="dashboard-api-agenda"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(agenda).toContain('id="dashboard-api-agenda">Programaciones</h2>');
    expect(agenda).toContain('aria-label="Mes anterior"');
    expect(agenda).toContain('aria-label="Mes siguiente"');
    expect(agenda).toMatch(/<a(?=[^>]*target="_blank")(?=[^>]*href="\/cronograma")[^>]*>/);
    expect(agenda).not.toContain('/documentos');
    expect(agenda).not.toContain('acta');
    expect(html).not.toContain('No fue posible consultar programaciones');
    expect(html).toContain('2026-2 (actual)');
    expect(usarResumenSeguimientoApi).toHaveBeenCalledWith(null, undefined);
    expect(usarPaginaTrabajosApi).not.toHaveBeenCalled();
  });

  it('agrupa el período y los accesos en el resumen de Inicio', () => {
    const html = renderizar(<DashboardSeguimientoApi />);
    const resumen = html.match(/<section[^>]*aria-labelledby="dashboard-api-total"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    const cabecera = resumen?.match(/<header[^>]*>([\s\S]*?)<\/header>/)?.[1];
    expect(cabecera).toContain('Período académico');
    expect(cabecera).toContain('id="dashboard-api-periodo"');
    expect(resumen).toContain('Consulta e historial');
    expect(resumen).toContain('Ver trabajos');
    expect(resumen).toContain('Trabajos registrados');
    expect(resumen).toContain('Sustentaciones programadas');
    expect(resumen).toContain('Resultados completos');
  });

  it('mantiene los diálogos de las métricas y filtra con opciones del catálogo de carreras', () => {
    const html = renderizar(<DashboardSeguimientoApi />);
    const resumen = html.match(/<section[^>]*aria-labelledby="dashboard-api-total"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(resumen.match(/<button[^>]+aria-haspopup="dialog"/g)).toHaveLength(3);
    expect(resumen).toMatch(/aria-pressed="true"[^>]*>Todas/);
    expect(resumen).toMatch(/aria-pressed="false"[^>]*>RED <strong>0<\/strong>/);
  });

  it('aplica la carrera de la URL al resumen y conserva el filtro en los accesos', () => {
    const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/dashboard?periodo=2026-2&carrera=RED']}>
      <DashboardSeguimientoApi />
    </MemoryRouter>);
    expect(usarResumenSeguimientoApi).toHaveBeenCalledWith('2026-2', 'RED');
    expect(html).toMatch(/aria-pressed="true"[^>]*>RED/);
    expect(html).toContain('/trabajos?periodo=2026-2&amp;carrera=RED');
    expect(html).toContain('/cronograma?carreraId=c-red');
  });

  it('conserva las tarjetas y las barras mientras se aplica el filtro', () => {
    usarResumenSeguimientoApi.mockReturnValue({ ...resumenBase(), actualizando: true });
    const html = renderizar(<DashboardSeguimientoApi />);
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('Trabajos registrados');
    expect(html).toContain('inicio-estados-barra');
    expect(html).toContain('No hay programaciones registradas');
  });

  it('Secretaría prioriza el seguimiento reciente y concentra los documentos en una acción', () => {
    const html = renderizar(<SecretariaSeguimientoApi />);
    expect(html).toContain('Andrea Mendoza');
    expect(html).toContain('9.00 / 10.00');
    expect(html).toContain('28/10/2026');
    expect(html).toContain('Buscar en Consulta e historial');
    expect(html).toContain('Buscar trabajo, estudiante o tutor');
    expect(html).toContain('Actualizar');
    expect(html).toContain('Rúbricas y actas');
    expect(html).toContain(`/trabajos/${ids.ti}`);
    expect(html).not.toContain('Abrir acta PDF');
    expect(html).not.toContain('Consulta sin edición académica');
    expect(usarSeguimientoTrabajosApi).toHaveBeenCalledWith({ pagina: 1, limite: 25, seguimientoSecretaria: 'trabajos' });
    expect(usarActasPaginadasApi).toHaveBeenCalledWith({ pagina: 1, limite: 10, periodo: '2026-2' }, { esperar: true });
  });

  it('Secretaría pagina los trabajos en el servidor', () => {
    usarSeguimientoTrabajosApi.mockReturnValue(paginaBase({ pagina: 1, limite: 25, total: 60, paginas: 3 }));
    const html = renderizar(<SecretariaSeguimientoApi />);
    expect(html).toContain('aria-label="Páginas de trabajos"');
    expect(html).toContain('1–25 de 60');
    expect(html).toContain('60 trabajos');
  });

  it('Coordinación filtra TI y SOFT sin cambiar el universo de registros recibido', () => {
    const html = renderizar(<CoordinacionSeguimientoApi />);
    expect(html).toContain('DEV-TI-001');
    expect(html).toContain('DEV-SOFT-001');
    expect(html).toContain('<option value="TI">TI</option>');
    expect(html).toContain('<option value="SOFT">SOFT</option>');
    expect(html).toContain('<div class="coordinacion-filtros-cabecera"><p role="status">2 trabajos</p>');
    expect(usarSeguimientoTrabajosApi).toHaveBeenCalledWith({ pagina: 1, limite: 25 });
    expect(html).toContain('coordinacion-api-carrera');
    expect(html).toContain('Ver expediente');
    expect(html).toContain('vista=independiente');
    expect(html).not.toContain('Actas archivadas');
    expect(html).not.toContain('/documentos?trabajoId=');
    expect(html).not.toContain('/resultados/');
    expect(usarActasPaginadasApi).not.toHaveBeenCalled();
    expect(html).not.toContain('Ver rúbrica PDF de Sofía Vera');
  });

  it('Consulta distingue resultados completos e incompletos y enlaza al UUID real del expediente', () => {
    const html = renderizar(<ConsultaSeguimientoApi />);
    expect(html).toContain('9.00 / 10.00');
    expect(html).toContain('Evaluaciones cerradas, consolidación incompleta');
    expect(html).toContain('Oral: evaluador 2 pendiente (sin evaluación)');
    expect(html).toContain('Sofía Vera');
    expect(html).toContain(`/trabajos/${ids.ti}`);
    expect(html).toContain(`/resultados/${ids.ti}/${ids.andrea}`);
    expect(html).not.toContain('001-2026-2-TI');
    expect(html).toContain('href="/rubricas-y-actas"');
    expect(html).not.toContain('Auditoría de cambios');
    expect(usarActasPaginadasApi).not.toHaveBeenCalled();
    expect(html).toContain('2 trabajo(s) · 3 estudiante(s) en esta página');
  });

  it('muestra responsable, fecha y cambios anteriores y nuevos en la bitácora', () => {
    usarAuditoriaApi.mockReturnValue({
      estado: 'listo',
      elementos: [{
        id: 'a1111111-1111-4111-8111-111111111111',
        ocurridoEn: '2026-11-10T12:00:00.000Z', actorId: 'GENARES:LOCAL_DEVELOPMENT', rolBase: 'genares',
        tabla: 'rubricas', claveRegistro: { id: 'r-1' }, operacion: 'UPDATE',
        antes: { estado_registro: 1 }, despues: { estado_registro: 0 },
      }],
      siguienteCursor: 'eyJvY3Vycmlkb0VuIjoiMjAyNiJ9',
      cargarMas: vi.fn(),
      recargar: vi.fn(),
    });
    const html = renderizar(<AuditoriaCambios />);
    expect(html).toContain('GENARES:LOCAL_DEVELOPMENT');
    expect(html).toContain('Antes');
    expect(html).toContain('Después');
    expect(html).toContain('estado_registro');
    expect(html).toContain('Cargar más cambios');
  });

  it('muestra errores API en lugar de recuperar expedientes locales', () => {
    usarSeguimientoTrabajosApi.mockReturnValue({
      ...paginaBase(), estado: 'error', trabajos: [], filtros: null, paginacion: null, error: new Error('Sin conexión'),
    });
    const html = renderizar(<ConsultaSeguimientoApi />);
    expect(html).toContain('Sin conexión');
    expect(html).not.toContain('DEV-TI-001');
    expect(html).not.toContain('Sistema de titulación de ejemplo');
  });

  it('Dashboard no presenta indicadores vacíos cuando falla la lectura de trabajos', () => {
    usarResumenSeguimientoApi.mockReturnValue({ estado: 'error', datos: null, error: new Error('NestJS no responde'), recargar });
    const html = renderizar(<DashboardSeguimientoApi />);
    expect(html).toContain('No fue posible consultar trabajos.');
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    expect(html).not.toContain('No hay trabajos disponibles.');
    expect(html).not.toContain('No hay trabajos registrados');
    expect(html).not.toContain('Sin estados para mostrar');
    expect(html).not.toContain('Resumen del período');
  });

  it('filtra las actas por el periodo elegido o el aplicado; Todos no filtra', () => {
    expect(periodoParaActas(null, '2026-2')).toBe('2026-2');
    expect(periodoParaActas('2026-1', '2026-2')).toBe('2026-1');
    expect(periodoParaActas('TODOS', '2026-2')).toBeUndefined();
    expect(periodoParaActas(null, undefined)).toBeUndefined();
  });
});
