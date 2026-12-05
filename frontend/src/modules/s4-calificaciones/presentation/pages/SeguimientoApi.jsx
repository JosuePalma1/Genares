import { consultarDocumentos } from '../services/documentosApi';
import { BotonSubirPagina, usarDesplazamientoPagina } from '../components/DesplazamientoPagina';
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, CalendarDays, ClipboardCheck, FileText, RefreshCw, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertaInstitucional, EncabezadoPagina, EnlaceConsulta, EstadoVacio, InsigniaEstado, InsigniaEstadoRegistro } from '../components/interfaz';
import { usarActasPaginadasApi, usarResumenSeguimientoApi, usarSeguimientoTrabajosApi } from '../hooks/usarSeguimientoApi';
import { usarPaginaTrabajosApi } from '../hooks/usarTrabajosApi';
import { usarValorDiferido } from '../hooks/usarValorDiferido';
import { Paginador } from '../components/Paginador';
import { SelectorPeriodo } from '../components/SelectorPeriodo';
import { BotonDocumentoPdf } from '../components/BotonPdf';
import { RubricasPdfEstudiante } from '../components/RubricasPdfEstudiante';
import { ModalFormularioCatalogo } from '../components/ModalFormularioCatalogo';
import { CalendarioProgramacionesInicio } from '../components/CalendarioProgramacionesInicio';
import { usarCarrerasApi } from '../hooks/usarCarrerasApi';
import { usarAuditoriaApi } from '../hooks/usarAuditoriaApi';
import {
  datosPendientes,
  etiquetaEstadoResultado,
  etiquetaEstadoTrabajo,
  fechaApi,
  nombrePersona,
  obtenerConsolidacion,
  obtenerResultadoEstudiante,
} from '../../domain/seguimientoAcademico';
import { codigoVisibleTrabajo, estadoAcademicoLegible, referenciaTrabajo } from '../../domain/etiquetasAcademicas';
import './seguimientoApi.css';

function Cargando({ texto = 'Cargando información…' }) {
  return <p role="status" className="seguimiento-api-status">{texto}</p>;
}

function ErrorRecurso({ recurso, alReintentar, nombre = 'la información solicitada' }) {
  return (
    <div role="alert" className="seguimiento-api-error">
      <strong>No fue posible consultar {nombre}.</strong>
      <span>{recurso.error?.message ?? 'No se recibió información válida.'}</span>
      <button className="button button-outline" type="button" onClick={alReintentar}>
        <RefreshCw size={16} aria-hidden="true" /> Reintentar
      </button>
    </div>
  );
}

function EstadoNoDisponible({ recurso, texto = 'La consulta no está disponible para este perfil.' }) {
  return <p className="seguimiento-api-unavailable"><strong>{texto}</strong>{recurso?.mensaje ? ` ${recurso.mensaje}` : ''}</p>;
}

function Indicador({ etiqueta, valor, detalle, icono: Icono, tono, alAbrir, cargando, seleccionado }) {
  const Tarjeta = alAbrir ? 'button' : 'article';
  return (
    <Tarjeta className={`seguimiento-api-metric${tono ? ` inicio-indicador-${tono}` : ''}`}
      {...(alAbrir ? { type: 'button', 'aria-haspopup': seleccionado === undefined ? 'dialog' : undefined, 'aria-pressed': seleccionado, 'aria-disabled': cargando || undefined,
        onClick: cargando ? undefined : alAbrir } : {})}>
      <span className={alAbrir ? 'inicio-indicador-etiqueta' : undefined}>
        {Icono && <Icono size={19} aria-hidden="true" />}
        <span>{etiqueta}</span>
        {alAbrir && <ArrowRight className="inicio-indicador-flecha" size={16} aria-hidden="true" />}
      </span>
      <strong>{valor}</strong>
      {detalle && <small>{detalle}</small>}
    </Tarjeta>
  );
}

function ResumenActas({ actas, recargar, alCambiarPagina }) {
  if (actas.estado === 'cargando') return <Cargando texto="Consultando actas archivadas…" />;
  if (actas.estado === 'error') return <ErrorRecurso recurso={actas} alReintentar={recargar} nombre="actas archivadas" />;
  if (actas.estado === 'no_disponible') return <EstadoNoDisponible recurso={actas} texto="La consulta de actas no está disponible actualmente." />;
  if (actas.datos.length === 0) {
    return <EstadoVacio title="No hay actas archivadas" />;
  }
  return (
    <>
    <div className="table-wrap">
      <table className="data-table responsive-table seguimiento-api-table">
        <caption className="sr-only">Actas archivadas</caption>
        <thead><tr><th>Número</th><th>Estudiante</th><th>Carrera y período</th><th>Nota registrada</th><th>Documento</th></tr></thead>
        <tbody>{actas.datos.map((acta) => (
          <tr key={acta.id}>
            <td data-label="Número"><InsigniaEstadoRegistro estadoRegistro={acta.estadoRegistro} /> {acta.numero}</td>
            <td data-label="Estudiante">{acta.estudiante}</td>
            <td data-label="Carrera y período">{acta.carrera} · {acta.periodo}</td>
            <td data-label="Nota registrada">{acta.notaFinal ?? 'No registrada'}</td>
            <td data-label="Documento">
              <BotonDocumentoPdf ruta={`/actas/${encodeURIComponent(acta.id)}/pdf`} etiqueta={`Abrir acta PDF ${acta.numero}`}>
                Abrir acta PDF
              </BotonDocumentoPdf>
            </td>
          </tr>
        ))}</tbody>
      </table>
    </div>
    {alCambiarPagina && <Paginador paginacion={actas.paginacion} alCambiar={alCambiarPagina} deshabilitado={actas.actualizando} etiqueta="Páginas de actas" />}
    </>
  );
}

function DetalleAuditoria({ titulo, valor }) {
  return (
    <details>
      <summary>{titulo}</summary>
      <pre>{valor == null ? 'Sin valores previos' : JSON.stringify(valor, null, 2)}</pre>
    </details>
  );
}

export function AuditoriaCambios() {
  const [tabla, establecerTabla] = useState('');
  const [registro, establecerRegistro] = useState('');
  const [filtros, establecerFiltros] = useState({ tabla: '', registro: '' });
  const consulta = usarAuditoriaApi(filtros);
  const filtrar = (evento) => {
    evento.preventDefault();
    establecerFiltros({ tabla, registro });
  };

  return (
    <section className="seguimiento-api-section" aria-labelledby="consulta-api-auditoria">
      <header className="seguimiento-api-section-heading">
        <div><h2 id="consulta-api-auditoria">Auditoría de cambios</h2><p>Bitácora de cambios S4 con actor, fecha y valores anteriores y nuevos.</p></div>
        <button className="button button-outline" type="button" onClick={consulta.recargar}><RefreshCw size={16} aria-hidden="true" /> Actualizar</button>
      </header>
      <form className="seguimiento-api-filters" onSubmit={filtrar}>
        <div className="field">
          <label htmlFor="auditoria-api-tabla">Tabla</label>
          <select id="auditoria-api-tabla" className="select" value={tabla} onChange={(evento) => establecerTabla(evento.target.value)}>
            <option value="">Todas las tablas</option>
            <option value="rubricas">Rúbricas</option>
            <option value="versiones_rubrica">Versiones de rúbrica</option>
            <option value="etapas_rubrica">Etapas de rúbrica</option>
            <option value="categorias_rubrica">Categorías de rúbrica</option>
            <option value="indicadores_rubrica">Indicadores</option>
            <option value="procesos_evaluacion">Procesos de evaluación</option>
            <option value="evaluaciones">Evaluaciones</option>
            <option value="calificaciones_evaluacion">Calificaciones</option>
            <option value="programaciones_sustentacion">Programaciones</option>
            <option value="programacion_estudiante">Participantes de programación</option>
            <option value="actas_archivadas">Actas archivadas</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="auditoria-api-registro">Identificador del registro</label>
          <input id="auditoria-api-registro" className="input" value={registro} onChange={(evento) => establecerRegistro(evento.target.value)} placeholder="UUID o parte del identificador" />
        </div>
        <button className="button button-outline" type="submit">Aplicar filtros</button>
      </form>
      {consulta.estado === 'cargando' && <Cargando texto="Consultando auditoría de cambios…" />}
      {consulta.estado === 'error' && (
        <div role="alert" className="seguimiento-api-error">
          <strong>No fue posible consultar la auditoría.</strong>
          <span>{consulta.error?.message ?? 'El perfil puede no tener permiso para consultar la bitácora.'}</span>
          <button className="button button-outline" type="button" onClick={consulta.recargar}><RefreshCw size={16} aria-hidden="true" /> Reintentar</button>
        </div>
      )}
      {consulta.estado === 'listo' && !consulta.elementos.length && <EstadoVacio title="No hay cambios registrados" description="No hay eventos que coincidan con estos filtros." />}
      {consulta.estado === 'listo' && consulta.elementos.length > 0 && (
        <div className="table-wrap">
          <table className="data-table responsive-table seguimiento-api-table">
            <caption className="sr-only">Auditoría de cambios realizados en tablas S4</caption>
            <thead><tr><th>Fecha</th><th>Actor y rol de base</th><th>Registro</th><th>Operación</th><th>Valores</th></tr></thead>
            <tbody>{consulta.elementos.map((evento) => <tr key={evento.id}>
              <td data-label="Fecha">{new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(evento.ocurridoEn))}</td>
              <td data-label="Actor y rol de base"><strong>{evento.actorId}</strong><span className="cell-subtitle">Rol BD: {evento.rolBase}{evento.aplicacion ? ` · ${evento.aplicacion}` : ''}</span></td>
              <td data-label="Registro"><strong>{evento.tabla}</strong><span className="cell-subtitle">{JSON.stringify(evento.claveRegistro)}</span></td>
              <td data-label="Operación">{evento.operacion}</td>
              <td data-label="Valores"><div className="seguimiento-api-auditoria-valores"><DetalleAuditoria titulo="Antes" valor={evento.antes} /><DetalleAuditoria titulo="Después" valor={evento.despues} /></div></td>
            </tr>)}</tbody>
          </table>
        </div>
      )}
      {consulta.estado === 'listo' && consulta.errorMas && (
        <div role="alert" className="seguimiento-api-error">
          <span>No fue posible cargar la siguiente página: {consulta.errorMas.message ?? 'error de consulta'}.</span>
          <button className="button button-outline" type="button" onClick={consulta.cargarMas}>Reintentar</button>
        </div>
      )}
      {consulta.estado === 'listo' && consulta.siguienteCursor && (
        <button className="button button-outline" type="button" onClick={consulta.cargarMas} disabled={consulta.cargandoMas}>
          {consulta.cargandoMas ? 'Cargando cambios…' : 'Cargar más cambios'}
        </button>
      )}
    </section>
  );
}

function Programacion({ trabajo }) {
  if (!trabajo.programacion) return <span>Sin programación registrada</span>;
  return (
    <span>
      {fechaApi(trabajo.programacion.fechaProgramada)} · {trabajo.programacion.horaProgramada}<br />
      {trabajo.programacion.sala} · {estadoAcademicoLegible(trabajo.programacion.estado)}
    </span>
  );
}

function AvisoConsolidacion({ recurso, alReintentar }) {
  if (recurso.estado === 'error') return <ErrorRecurso recurso={recurso} alReintentar={alReintentar} nombre="resultados consolidados" />;
  if (recurso.estado === 'parcial') return <p role="status" className="seguimiento-api-unavailable">Algunos resultados no pudieron consultarse. Los datos disponibles por trabajo se identifican individualmente.</p>;
  if (recurso.estado === 'no_disponible') return <EstadoNoDisponible recurso={recurso} texto="La consulta de evaluaciones no está disponible." />;
  return null;
}

/** Trabajos por página en Secretaría, Coordinación y Consulta; solo esos se consolidan. */
export const SEGUIMIENTO_POR_PAGINA = 25;
export const ACTAS_POR_PAGINA = 10;
const EXPEDIENTES_POR_PAGINA = 8;

/** Código de periodo para filtrar actas: el elegido o el aplicado por el servidor; `TODOS` no filtra. */
export function periodoParaActas(periodoElegido, periodoServidor) {
  const valor = periodoElegido ?? periodoServidor;
  return valor && valor !== 'TODOS' ? valor : undefined;
}

function FiltroPeriodo({ id, periodo, filtros, alCambiar }) {
  return (
    <div className="field">
      <label htmlFor={id}>Período académico</label>
      <SelectorPeriodo id={id} valor={periodo ?? filtros?.periodo ?? 'TODOS'} periodos={filtros?.periodos ?? []} alCambiar={alCambiar} />
    </div>
  );
}

function ResultadoParcial({ resumen }) {
  if (resumen.datos?.resultados.estado !== 'parcial') return null;
  return <p role="status" className="seguimiento-api-unavailable">Algunos resultados no pudieron consultarse. El conteo incluye solo los trabajos que respondieron.</p>;
}

function TrabajosDelIndicador({ periodo, carrera, estado, mostrarModal }) {
  const [texto, establecerTexto] = useState('');
  const [pagina, establecerPagina] = useState(1);
  const buscar = usarValorDiferido(texto.trim());
  const consulta = usarPaginaTrabajosApi({ periodo, pagina, limite: EXPEDIENTES_POR_PAGINA, buscar, ...(carrera && { carrera }), ...(estado && { estado }) });
  const consultando = texto.trim() !== buscar || consulta.actualizando;

  function cambiarBusqueda(evento) {
    establecerTexto(evento.target.value);
    establecerPagina(1);
  }

  const listado = (
    <>
      <div className="field inicio-detalle-busqueda">
        <label htmlFor="inicio-detalle-buscar"><Search size={16} aria-hidden="true" /> Buscar expedientes</label>
        <input id="inicio-detalle-buscar" className="input" type="search" value={texto} onChange={cambiarBusqueda} placeholder="Título del trabajo o nombre del estudiante" />
      </div>
      {consultando ? <Cargando texto="Buscando expedientes…" />
        : consulta.estado === 'cargando' ? <Cargando texto="Cargando expedientes…" />
          : consulta.estado === 'error' ? <ErrorRecurso recurso={consulta} alReintentar={consulta.recargar} nombre="los expedientes" />
            : !consulta.trabajos.length && <p role="status">{buscar ? 'No se encontraron expedientes para esta búsqueda.'
              : estado ? 'No hay trabajos en este estado para el período seleccionado.' : 'No hay trabajos para este período.'}</p>}
      {consulta.trabajos.length > 0 && (
        <ul className="inicio-detalle-expedientes" aria-label="Expedientes del indicador" aria-busy={consultando}>
          {consulta.trabajos.map((trabajo) => (
            <li key={trabajo.id}>
              <div><strong>{referenciaTrabajo(trabajo)}</strong><small>{etiquetaEstadoTrabajo(trabajo.estado)}</small></div>
              <EnlaceConsulta className="button button-outline" to={`/trabajos/${trabajo.id}`} vistaIndependiente>Abrir expediente</EnlaceConsulta>
            </li>
          ))}
        </ul>
      )}
    </>
  );

  return mostrarModal(listado, (
    <Paginador paginacion={consulta.paginacion} alCambiar={establecerPagina} deshabilitado={consultando} etiqueta="Páginas de expedientes del indicador" />
  ));
}

function DetalleIndicadorInicio({ detalle, datos, alCerrar }) {
  const esTrabajo = detalle.tipo === 'trabajos';
  const esAgenda = detalle.tipo === 'agenda';
  const { carrera, estado, cantidad } = detalle;
  const periodo = datos.periodo;
  const titulo = estado ? etiquetaEstadoTrabajo(estado)
    : esTrabajo ? 'Trabajos registrados' : esAgenda ? 'Sustentaciones programadas' : 'Resultados completos';
  const total = cantidad ?? (esTrabajo ? datos.trabajos.total : esAgenda ? datos.programaciones : datos.resultados.completos);
  const rutaTrabajos = `/trabajos?${new URLSearchParams({ periodo, ...(carrera && { carrera: carrera.codigo }), ...(estado && { estado }) })}`;
  const rutaCronograma = carrera ? `/cronograma?${new URLSearchParams({ carreraId: carrera.id })}` : '/cronograma';
  const destino = esTrabajo ? rutaTrabajos : esAgenda ? rutaCronograma : '/consulta';
  const etiquetaDestino = esTrabajo ? 'Ver trabajos' : esAgenda ? 'Abrir cronograma' : 'Consulta e historial';

  function mostrarModal(contenido, paginador) {
    return (
      <ModalFormularioCatalogo abierto titulo={titulo} etiquetaSeccion={estado ? 'Estados de trabajos' : 'Resumen del período'} className="inicio-detalle-modal" alCerrar={alCerrar}
        descripcion={carrera?.nombre}
        acciones={<>
          {paginador}
          <div className="inicio-detalle-botones">
            <button className="button button-outline" type="button" onClick={alCerrar}>Cerrar</button>
            <Link className="button button-primary" to={destino} onClick={alCerrar}>{etiquetaDestino}</Link>
          </div>
        </>}>
        <dl className="inicio-detalle-cifras">
          <div><dt>Período académico</dt><dd>{periodo === 'TODOS' ? 'Todos los períodos' : periodo}</dd></div>
          <div><dt>{esAgenda ? 'Sesiones registradas' : esTrabajo ? 'Trabajos' : 'Resultados individuales'}</dt><dd>{total}</dd></div>
          {!esTrabajo && !esAgenda && <div><dt>Trabajos consultados</dt><dd>{datos.resultados.trabajosConsultados}</dd></div>}
        </dl>
        {contenido}
      </ModalFormularioCatalogo>
    );
  }

  if (esTrabajo) return <TrabajosDelIndicador periodo={periodo} carrera={carrera?.codigo} estado={estado} mostrarModal={mostrarModal} />;

  return mostrarModal(esAgenda
    ? <p>El total cuenta las sesiones de sustentación registradas para los trabajos visibles en el período. En el cronograma puedes consultar sus fechas, horas, salas y tribunales.</p>
    : <>
      <p>Se cuenta un resultado por estudiante cuando reúne sus evaluaciones requeridas. En Consulta e historial puedes abrir su resultado individual.</p>
      {datos.resultados.trabajosConError > 0 && <p role="status">{datos.resultados.trabajosConError} trabajos no pudieron consultarse.</p>}
    </>);
}

export function DashboardSeguimientoApi() {
  const { carreras } = usarCarrerasApi();
  const [detalle, establecerDetalle] = useState(null);
  const [parametros, establecerParametros] = useSearchParams();
  const periodo = parametros.get('periodo')?.slice(0, 20) || null;
  const carrera = carreras.find(({ codigo }) => codigo === parametros.get('carrera'));
  const filtrosTrabajos = new URLSearchParams({ ...(periodo && { periodo }), ...(carrera && { carrera: carrera.codigo }) });
  const rutaTrabajos = filtrosTrabajos.size ? `/trabajos?${filtrosTrabajos}` : '/trabajos';
  const resumen = usarResumenSeguimientoApi(periodo, carrera?.codigo);
  const datos = resumen.datos;
  const estados = datos?.trabajos.porEstado ?? [];
  const maximoPorEstado = Math.max(1, ...estados.map(({ cantidad }) => cantidad));
  const cantidadPorCarrera = new Map((datos?.trabajos.porCarrera ?? []).map(({ codigo, cantidad }) => [codigo, cantidad]));
  // Un indicador por cada carrera registrada en la base, en el orden del catálogo.
  const porCarrera = carreras.map(({ codigo, nombre, id }) => ({ codigo, nombre, id, cantidad: cantidadPorCarrera.get(codigo) ?? 0 }));
  const totalTodas = (datos?.trabajos.porCarrera ?? []).reduce((total, { cantidad }) => total + cantidad, 0);
  function cambiarFiltro(clave, valor) {
    const siguientes = new URLSearchParams(parametros);
    if (valor) siguientes.set(clave, valor);
    else siguientes.delete(clave);
    establecerDetalle(null);
    establecerParametros(siguientes, { replace: true });
  }
  const accesos = (
    <div className="inicio-resumen-accesos">
      <Link className="button button-outline" to="/consulta">Consulta e historial</Link>
      <Link className="button button-primary" to={rutaTrabajos}>Ver trabajos</Link>
    </div>
  );

  return (
    <div className="seguimiento-api-page dashboard-api-page">
      {resumen.estado !== 'listo' && <><h1 className="sr-only">Seguimiento académico</h1>{accesos}</>}
      {resumen.estado === 'cargando' ? <Cargando /> : resumen.estado === 'error' ? <ErrorRecurso recurso={resumen} alReintentar={resumen.recargar} nombre="trabajos" /> : (
        <>
          <ResultadoParcial resumen={resumen} />
          <section className="seguimiento-api-section" aria-labelledby="dashboard-api-total">
            <header className="inicio-resumen-cabecera">
              <h1 id="dashboard-api-total">Resumen del período</h1>
              <FiltroPeriodo id="dashboard-api-periodo" periodo={periodo} filtros={datos} alCambiar={(valor) => cambiarFiltro('periodo', valor)} />
            </header>
            <div className="inicio-resumen-metricas">
              <div className="seguimiento-api-metrics" aria-busy={resumen.actualizando}>
                <Indicador etiqueta="Trabajos registrados" valor={datos.trabajos.total} icono={FileText} tono="principal" cargando={resumen.actualizando} alAbrir={() => establecerDetalle({ tipo: 'trabajos' })} />
                <Indicador etiqueta="Sustentaciones programadas" valor={datos.programaciones} icono={CalendarDays} tono="agenda" cargando={resumen.actualizando} alAbrir={() => establecerDetalle({ tipo: 'agenda' })} />
                <Indicador etiqueta="Resultados completos" valor={datos.resultados.completos} icono={ClipboardCheck} tono="resultados" cargando={resumen.actualizando} alAbrir={() => establecerDetalle({ tipo: 'resultados' })} />
              </div>
            </div>
            <div className="inicio-resumen-pie">
              {porCarrera.length > 0 && <ul className="inicio-carreras" aria-label="Filtrar por carrera">
                <li><button type="button" aria-pressed={!carrera} onClick={() => cambiarFiltro('carrera', '')}>
                  Todas <strong>{totalTodas}</strong>
                </button></li>
                {porCarrera.map((opcion) => (
                  <li key={opcion.id}>
                    <button type="button" aria-pressed={carrera?.codigo === opcion.codigo} title={opcion.nombre}
                      onClick={() => cambiarFiltro('carrera', opcion.codigo)}>
                      {opcion.codigo} <strong>{opcion.cantidad}</strong>
                    </button>
                  </li>
                ))}
              </ul>}
              {accesos}
            </div>
          </section>

          <div className="seguimiento-api-columns">
            <section className="seguimiento-api-section inicio-tarjeta-estados" aria-labelledby="dashboard-api-estados" aria-busy={resumen.actualizando}>
              <h2 id="dashboard-api-estados">Estados de trabajos</h2>
              {estados.length ? (
                <ul className="inicio-estados">
                  {estados.map(({ estado, cantidad }) => (
                    <li key={estado}>
                      <button type="button" aria-haspopup="dialog" aria-disabled={resumen.actualizando || undefined}
                        onClick={resumen.actualizando ? undefined : () => establecerDetalle({ tipo: 'trabajos', estado, cantidad })}>
                        <span>{etiquetaEstadoTrabajo(estado)}</span>
                        <strong>{cantidad}</strong>
                        <ArrowRight size={16} aria-hidden="true" />
                        <span className="inicio-estados-escala" aria-hidden="true">
                          <span className="inicio-estados-barra" style={{ inlineSize: `${100 * cantidad / maximoPorEstado}%` }} />
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <EstadoVacio title="Sin estados para mostrar" description="No hay trabajos registrados." />}
            </section>
            <CalendarioProgramacionesInicio periodo={periodo ?? datos.periodo} total={datos.programaciones}
              carreraId={carrera?.id} />
          </div>

        </>
      )}
      {detalle && datos && !resumen.actualizando && <DetalleIndicadorInicio detalle={{ ...detalle, carrera }} datos={datos} alCerrar={() => establecerDetalle(null)} />}
    </div>
  );
}

function DocumentosSecretaria({ trabajo, estudiantes, consolidadas, alCerrar }) {
  const [documentos, establecerDocumentos] = useState({ estado: 'cargando' });
  useEffect(() => {
    const controlador = new AbortController();
    consultarDocumentos(`/trabajos/${encodeURIComponent(trabajo.id)}`, controlador.signal)
      .then(({ actas }) => { if (!controlador.signal.aborted) establecerDocumentos({ estado: 'listo', actas }); })
      .catch(() => { if (!controlador.signal.aborted) establecerDocumentos({ estado: 'error' }); });
    return () => controlador.abort();
  }, [trabajo.id]);

  return (
    <ModalFormularioCatalogo abierto titulo="Rúbricas y actas" descripcion={referenciaTrabajo(trabajo)} etiquetaSeccion="" className="secretaria-documentos-modal" alCerrar={alCerrar}
      acciones={<button className="button button-outline" type="button" onClick={alCerrar}>Cerrar</button>}>
      {documentos.estado === 'cargando' && <Cargando texto="Consultando actas…" />}
      {documentos.estado === 'error' && <p role="alert">No se pudieron consultar las actas de este trabajo.</p>}
      {estudiantes.map((estudiante) => {
        const actas = documentos.actas?.find(({ estudianteId }) => estudianteId === estudiante.id)?.archivadas ?? [];
        const completo = consolidadas.has(estudiante.id);
        return (
          <section className="secretaria-documentos-estudiante" key={estudiante.id}>
            <h3>{nombrePersona(estudiante)}</h3>
            {completo
              ? <RubricasPdfEstudiante trabajo={trabajo} estudiante={estudiante} agrupar />
              : <p>Evaluación pendiente de completar.</p>}
            {actas.length > 0 ? actas.map((acta) => (
              <BotonDocumentoPdf key={acta.id} ruta={`/actas/${encodeURIComponent(acta.id)}/pdf`}>Abrir acta {acta.numero}</BotonDocumentoPdf>
            )) : documentos.estado === 'listo' && <p>Sin acta archivada.</p>}
            {completo && documentos.estado === 'listo' && actas.length === 0 && <Link className="button button-sm button-outline"
              to={`/rubricas-y-actas?${new URLSearchParams({ trabajoId: trabajo.id, estudianteId: estudiante.id })}`}>Gestionar acta de defensa</Link>}
          </section>
        );
      })}
    </ModalFormularioCatalogo>
  );
}

export function SecretariaSeguimientoApi() {
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const [periodo, establecerPeriodo] = useState(null);
  const [texto, establecerTexto] = useState('');
  const busqueda = usarValorDiferido(texto.trim());
  const [vista, establecerVista] = useState('trabajos');
  const [pagina, establecerPagina] = useState(1);
  const [paginaActas, establecerPaginaActas] = useState(1);
  const [documentos, establecerDocumentos] = useState(null);
  const resumen = usarResumenSeguimientoApi(periodo);
  const consulta = usarSeguimientoTrabajosApi({
    pagina, limite: SEGUIMIENTO_POR_PAGINA,
    seguimientoSecretaria: vista === 'actas' ? 'trabajos' : vista,
    ...(periodo ? { periodo } : {}),
    ...(busqueda && vista !== 'actas' ? { buscar: busqueda } : {}),
  });
  const periodoActas = periodoParaActas(periodo, consulta.filtros?.periodo);
  const actas = usarActasPaginadasApi(
    { pagina: paginaActas, limite: ACTAS_POR_PAGINA, ...(periodoActas ? { periodo: periodoActas } : {}), ...(busqueda && vista === 'actas' ? { estudiante: busqueda } : {}) },
    { esperar: vista !== 'actas' || (periodo === null && !consulta.filtros) },
  );
  const consolidaciones = consulta.consolidaciones.datos ?? {};
  const metrica = (valor) => resumen.estado === 'listo' ? valor(resumen.datos) : resumen.estado === 'cargando' ? '…' : 'No disponible';
  const cambiarPeriodo = (valor) => { establecerPeriodo(valor); establecerPagina(1); establecerPaginaActas(1); };
  const cambiarVista = (valor) => { establecerVista(valor); establecerPagina(1); establecerPaginaActas(1); };
  const actualizando = texto.trim() !== busqueda || resumen.actualizando || (vista === 'actas' ? actas.actualizando : consulta.actualizando);
  const total = vista === 'actas' ? actas.paginacion?.total ?? 0 : consulta.paginacion?.total ?? 0;
  const unidad = vista === 'actas' ? (total === 1 ? 'acta' : 'actas') : (total === 1 ? 'trabajo' : 'trabajos');
  const titulo = { trabajos: 'Trabajos y resultados', resultados: 'Resultados completos recientes', programaciones: 'Programaciones', actas: 'Actas archivadas' }[vista];
  function actualizar() {
    void resumen.recargar?.();
    if (vista === 'actas') void actas.recargar();
    else void consulta.recargar();
  }

  return (
    <div className="seguimiento-api-page" id="secretaria-inicio" tabIndex={-1}>
      <EncabezadoPagina title="Seguimiento de Secretaría" />
      <section className="seguimiento-api-section secretaria-filtros" aria-label="Período de Secretaría">
        <FiltroPeriodo id="secretaria-api-periodo" periodo={periodo} filtros={consulta.filtros} alCambiar={cambiarPeriodo} />
        <div className="field secretaria-buscador">
          <label htmlFor="secretaria-api-buscar">{vista === 'actas' ? 'Buscar estudiante' : 'Buscar trabajo, estudiante o tutor'}</label>
          <input id="secretaria-api-buscar" className="input" type="search" value={texto}
            onChange={(evento) => { establecerTexto(evento.target.value); establecerPagina(1); establecerPaginaActas(1); }} />
        </div>
        <p role="status">{actualizando ? 'Actualizando…' : `${total} ${unidad}`}</p>
        <Link className="button button-outline" to="/consulta">Buscar en Consulta e historial</Link>
        <button className="button button-outline" type="button" disabled={actualizando} onClick={actualizar}>
          <RefreshCw size={16} aria-hidden="true" /> Actualizar
        </button>
      </section>
      <ResultadoParcial resumen={resumen} />
      <section className="seguimiento-api-section" aria-label="Resumen de Secretaría">
        <div className="seguimiento-api-metrics">
          <Indicador etiqueta="Trabajos" valor={metrica((d) => d.trabajos.total)} icono={FileText} tono="principal" seleccionado={vista === 'trabajos'} alAbrir={() => cambiarVista('trabajos')} />
          <Indicador etiqueta="Resultados individuales completos" valor={metrica((d) => d.resultados.completos)} icono={ClipboardCheck} tono="resultados" seleccionado={vista === 'resultados'} alAbrir={() => cambiarVista('resultados')} />
          <Indicador etiqueta="Programaciones" valor={metrica((d) => d.programaciones)} icono={CalendarDays} tono="agenda" seleccionado={vista === 'programaciones'} alAbrir={() => cambiarVista('programaciones')} />
          <Indicador etiqueta="Actas archivadas" valor={metrica((d) => d.actas)} icono={FileText} tono="actas" seleccionado={vista === 'actas'} alAbrir={() => cambiarVista('actas')} />
        </div>
      </section>
      <section className="seguimiento-api-section" aria-labelledby="secretaria-api-listado">
        <header className="seguimiento-api-section-heading">
          <h2 id="secretaria-api-listado">{titulo}</h2>
          {vista === 'actas' && actas.datos.length > 0 && <Link className="button button-outline" to="/rubricas-y-actas">Ir a Rúbricas y actas</Link>}
        </header>
        {vista === 'actas' ? <ResumenActas actas={actas} recargar={actas.recargar} alCambiarPagina={establecerPaginaActas} />
          : consulta.estado === 'cargando' ? <Cargando />
          : consulta.estado === 'error' ? <ErrorRecurso recurso={consulta} alReintentar={consulta.recargar} nombre="trabajos" />
          : <>
            <AvisoConsolidacion recurso={consulta.consolidaciones} alReintentar={consulta.recargar} />
            {consulta.trabajos.length === 0 ? <EstadoVacio title="No hay registros para esta consulta" /> : <>
              <div className="table-wrap">
                <table className="data-table responsive-table secretaria-tabla">
                  <caption className="sr-only">{titulo}</caption>
                  <thead><tr><th>Trabajo, carrera y modalidad</th><th>Estudiantes y resultados</th><th>Tutoría y tribunal</th><th>Programación</th><th>Consulta</th></tr></thead>
                  <tbody>{consulta.trabajos.map((trabajo) => {
                    const resultados = trabajo.estudiantes.map((estudiante) => ({ estudiante, resultado: obtenerResultadoEstudiante(consolidaciones, trabajo.id, estudiante.id) }));
                    const completas = new Set(resultados.filter(({ resultado }) => resultado?.resultadoFinal).map(({ estudiante }) => estudiante.id));
                    const estudiantes = vista === 'resultados' && completas.size ? resultados.filter(({ estudiante }) => completas.has(estudiante.id)) : resultados;
                    return (
                      <tr key={trabajo.id}>
                        <td data-label="Trabajo, carrera y modalidad"><div>
                          <strong>{referenciaTrabajo(trabajo)}</strong>
                          <span className="cell-subtitle">{trabajo.codigoCarrera} · {trabajo.modalidad} · {trabajo.periodo}</span>
                          <InsigniaEstado estado={etiquetaEstadoTrabajo(trabajo.estado)} />
                        </div></td>
                        <td data-label="Estudiantes y resultados"><div>
                          {estudiantes.map(({ estudiante, resultado }) => <div key={estudiante.id}>
                            <strong>{nombrePersona(estudiante)}</strong>
                            <span className="cell-subtitle">{resultado?.resultadoFinal ? `${resultado.resultadoFinal.calificacion} / ${resultado.resultadoFinal.calificacionMaxima}`
                              : resultado ? etiquetaEstadoResultado(resultado.estado)
                              : consulta.consolidaciones.estado === 'cargando' ? 'Cargando resultado…' : 'Resultado no disponible'}</span>
                          </div>)}
                        </div></td>
                        <td data-label="Tutoría y tribunal"><div>
                          <span>{trabajo.tutores.map(nombrePersona).join(' / ') || 'Sin tutor'}</span>
                          <span className="cell-subtitle">{trabajo.miembrosTribunal.map(nombrePersona).join(' / ') || 'Sin tribunal'}</span>
                        </div></td>
                        <td data-label="Programación"><div>
                          {vista === 'programaciones' && trabajo.sesiones?.length
                            ? trabajo.sesiones.map((sesion) => <span className="seguimiento-api-block" key={sesion.id}>
                              <Programacion trabajo={{ programacion: { ...sesion, fechaProgramada: sesion.fecha, horaProgramada: sesion.inicio } }} />
                            </span>)
                            : <Programacion trabajo={trabajo} />}
                        </div></td>
                        <td data-label="Consulta"><div className="secretaria-acciones-fila">
                          <EnlaceConsulta className="button button-sm button-outline" to={`/trabajos/${trabajo.id}`} vistaIndependiente>Expediente</EnlaceConsulta>
                          {(completas.size > 0 || trabajo.estado === 'EVALUACION_COMPLETADA' || trabajo.estado === 'FINALIZADO') &&
                            <button className="button button-sm button-outline" type="button" aria-haspopup="dialog"
                              onClick={() => establecerDocumentos({ trabajo, estudiantes: estudiantes.map(({ estudiante }) => estudiante), consolidadas: completas })}>Rúbricas y actas</button>}
                        </div></td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
              <Paginador paginacion={consulta.paginacion} alCambiar={establecerPagina} deshabilitado={consulta.actualizando} etiqueta="Páginas de trabajos" />
            </>}
          </>}
      </section>
      {documentos && <DocumentosSecretaria {...documentos} alCerrar={() => establecerDocumentos(null)} />}
      <BotonSubirPagina visible={mostrarSubir} desplazarHasta={desplazarHasta} idInicio="secretaria-inicio" etiqueta="Subir al inicio de Secretaría" />
    </div>
  );
}

export function CoordinacionSeguimientoApi() {
  const { mostrarSubir, desplazarHasta } = usarDesplazamientoPagina();
  const { carreras } = usarCarrerasApi();
  const [carrera, establecerCarrera] = useState('TODAS');
  const [estado, establecerEstado] = useState('TODOS');
  const [periodo, establecerPeriodo] = useState(null);
  const [texto, establecerTexto] = useState('');
  const [pagina, establecerPagina] = useState(1);
  const busqueda = usarValorDiferido(texto);
  const consulta = usarSeguimientoTrabajosApi({
    pagina, limite: SEGUIMIENTO_POR_PAGINA,
    ...(periodo ? { periodo } : {}),
    ...(carrera !== 'TODAS' ? { carrera } : {}),
    ...(estado !== 'TODOS' ? { estado } : {}),
    ...(busqueda.trim() ? { buscar: busqueda.trim() } : {}),
  });
  const trabajos = consulta.trabajos;
  const consolidaciones = consulta.consolidaciones.datos ?? {};
  const cargandoResultados = consulta.consolidaciones.estado === 'cargando';
  // Las carreras del filtro provienen del catálogo de la base; solo las activas.
  const carrerasDisponibles = carreras.filter((c) => c.estaActivo);
  const estadosDisponibles = consulta.filtros?.estados ?? [];
  const filtrosActivos = carrera !== 'TODAS' || estado !== 'TODOS' || periodo !== null || Boolean(texto);
  const cambiar = (establecer) => (valor) => { establecer(valor); establecerPagina(1); };
  const limpiar = () => { establecerCarrera('TODAS'); establecerEstado('TODOS'); establecerPeriodo(null); establecerTexto(''); establecerPagina(1); };
  return (
    <div className="seguimiento-api-page" id="coordinacion-inicio" tabIndex={-1}>
      <EncabezadoPagina
        title="Seguimiento de Coordinación"
        className="coordinacion-encabezado"
      />
      {consulta.estado !== 'error' && <AvisoConsolidacion recurso={consulta.consolidaciones} alReintentar={consulta.recargar} />}
      {consulta.estado === 'cargando' ? <Cargando /> : consulta.estado === 'error' ? <ErrorRecurso recurso={consulta} alReintentar={consulta.recargar} nombre="trabajos" /> : (
        <>
          <section className="seguimiento-api-section coordinacion-filtros" aria-label="Filtros de Coordinación">
            <div className="coordinacion-filtros-cabecera">
              {filtrosActivos && <button className="button button-outline" type="button" onClick={limpiar}>Limpiar filtros</button>}
              <p role="status">{consulta.actualizando ? 'Actualizando…' : (consulta.paginacion?.total === 1 ? '1 trabajo' : `${consulta.paginacion?.total ?? 0} trabajos`)}</p>
            </div>
            <div className="coordinacion-filtros-campos">
              <div className="field"><label htmlFor="coordinacion-api-carrera">Carrera</label><select id="coordinacion-api-carrera" className="select" value={carrera} onChange={(evento) => cambiar(establecerCarrera)(evento.target.value)}><option value="TODAS">Todas las carreras</option>{carrerasDisponibles.map((c) => <option key={c.id} value={c.codigo}>{c.codigo}</option>)}</select></div>
              <div className="field"><label htmlFor="coordinacion-api-estado">Estado del trabajo</label><select id="coordinacion-api-estado" className="select" value={estado} onChange={(evento) => cambiar(establecerEstado)(evento.target.value)}><option value="TODOS">Todos</option>{estadosDisponibles.map((valor) => <option key={valor} value={valor}>{etiquetaEstadoTrabajo(valor)}</option>)}</select></div>
              <FiltroPeriodo id="coordinacion-api-periodo" periodo={periodo} filtros={consulta.filtros} alCambiar={cambiar(establecerPeriodo)} />
              <div className="field"><label htmlFor="coordinacion-api-buscar">Buscar trabajo, estudiante o tutor</label><input id="coordinacion-api-buscar" className="input" type="search" value={texto} onChange={(evento) => cambiar(establecerTexto)(evento.target.value)} /></div>
            </div>
          </section>
          {trabajos.length ? (
            <section className="seguimiento-api-section" aria-labelledby="coordinacion-api-resultados">
              <header className="seguimiento-api-section-heading">
                <h2 id="coordinacion-api-resultados">Expedientes de titulación</h2>
              </header>
              <div className="table-wrap">
                <table className="data-table responsive-table seguimiento-api-table coordinacion-tabla" aria-busy={consulta.actualizando || cargandoResultados}>
                  <caption className="sr-only">Trabajos y relaciones académicas de coordinación</caption>
                  <thead><tr><th>Trabajo y estudiantes</th><th>Tutores</th><th>Tribunal y programación</th><th>Estado y resultados</th><th>Consulta</th></tr></thead>
                  <tbody>{trabajos.map((trabajo) => {
                    const consolidacion = obtenerConsolidacion(consolidaciones, trabajo.id);
                    const resultados = trabajo.estudiantes.map((estudiante) => {
                      const resultado = obtenerResultadoEstudiante(consolidaciones, trabajo.id, estudiante.id);
                      return {
                        estudiante,
                        nota: resultado?.resultadoFinal,
                        estado: resultado ? etiquetaEstadoResultado(resultado.estado)
                          : consolidacion ? 'Sin resultado individual' : 'Resultado no disponible',
                      };
                    });
                    const estadoCompartido = resultados.length > 0
                      && resultados.every(({ nota, estado }) => !nota && estado === resultados[0].estado);
                    return (
                      <tr key={trabajo.id}>
                        <td data-label="Trabajo y estudiantes">
                          <div>
                            <strong>{referenciaTrabajo(trabajo)}</strong>
                            <span className="cell-subtitle">{trabajo.codigoCarrera}{(periodo ?? consulta.filtros?.periodo ?? 'TODOS') === 'TODOS' && ` · ${trabajo.periodo}`}</span>
                            {trabajo.estudiantes.map((estudiante) => <span className="seguimiento-api-block" key={estudiante.id}>{nombrePersona(estudiante)}</span>)}
                          </div>
                        </td>
                        <td data-label="Tutores">
                          <div>
                            {trabajo.tutores.length ? trabajo.tutores.map((tutor) => (
                              <span className="seguimiento-api-block" key={tutor.idAsignacion}>{nombrePersona(tutor)}{tutor.finalizadoEn ? ' (anterior)' : ''}</span>
                            )) : 'Sin tutor asociado'}
                          </div>
                        </td>
                        <td data-label="Tribunal y programación">
                          <div>
                            <span>{trabajo.estadoTribunal === 'CONFIRMADO' ? trabajo.miembrosTribunal.map(nombrePersona).join(' / ') : 'Tribunal sin confirmar'}</span>
                            <span className="cell-subtitle">{trabajo.programacion ? <Programacion trabajo={trabajo} /> : 'Sin programación'}</span>
                          </div>
                        </td>
                        <td data-label="Estado y resultados">
                          <div>
                            <InsigniaEstado estado={etiquetaEstadoTrabajo(trabajo.estado)} />
                            {cargandoResultados ? <span className="seguimiento-api-block">Cargando resultados…</span>
                              : estadoCompartido ? <span className="seguimiento-api-block">{resultados[0].estado}</span>
                              : resultados.map(({ estudiante, nota, estado }) => (
                                <span className="seguimiento-api-block" key={estudiante.id}>
                                  {nombrePersona(estudiante)} <strong>{nota ? `${nota.calificacion} / ${nota.calificacionMaxima}` : estado}</strong>
                                </span>
                              ))}
                          </div>
                        </td>
                        <td data-label="Consulta">
                          <div>
                            <EnlaceConsulta className="button button-sm button-outline" to={`/trabajos/${trabajo.id}`} vistaIndependiente>Ver expediente</EnlaceConsulta>
                          </div>
                        </td>
                      </tr>
                    );
                  })}</tbody>
                </table>
              </div>
              <Paginador paginacion={consulta.paginacion} alCambiar={establecerPagina} deshabilitado={consulta.actualizando} etiqueta="Páginas de expedientes" />
            </section>
          ) : filtrosActivos
            ? <EstadoVacio title="No hay coincidencias" description="No existen trabajos con los filtros seleccionados." accion={<button className="button button-outline" type="button" onClick={limpiar}>Limpiar filtros</button>} />
            : (
              <section className="seguimiento-api-section" aria-labelledby="coordinacion-api-resultados">
                <header className="seguimiento-api-section-heading"><div><h2 id="coordinacion-api-resultados">Expedientes de titulación</h2><p>Estudiantes, tutorías, tribunal, agenda y resultados.</p></div></header>
                <EstadoVacio title="No hay trabajos registrados" description="No hay expedientes para mostrar en el período actual." />
              </section>
            )}
        </>
      )}
      <BotonSubirPagina visible={mostrarSubir} desplazarHasta={desplazarHasta}
        idInicio="coordinacion-inicio" etiqueta="Subir al inicio de Coordinación" />
    </div>
  );
}

export function ConsultaSeguimientoApi() {
  const carrerasApi = usarCarrerasApi();
  const [texto, establecerTexto] = useState('');
  const [carrera, establecerCarrera] = useState('TODAS');
  const [estadoTrabajo, establecerEstadoTrabajo] = useState('TODOS');
  const [periodo, establecerPeriodo] = useState(null);
  const [pagina, establecerPagina] = useState(1);
  const busqueda = usarValorDiferido(texto);
  const consulta = usarSeguimientoTrabajosApi({
    pagina, limite: SEGUIMIENTO_POR_PAGINA,
    ...(periodo ? { periodo } : {}),
    ...(carrera !== 'TODAS' ? { carrera } : {}),
    ...(estadoTrabajo !== 'TODOS' ? { estado: estadoTrabajo } : {}),
    ...(busqueda.trim() ? { buscar: busqueda.trim() } : {}),
  });
  const trabajos = consulta.trabajos;
  const registros = useMemo(() => trabajos.flatMap((trabajo) => trabajo.estudiantes.map((estudiante) => ({ trabajo, estudiante }))), [trabajos]);
  const estadosDisponibles = consulta.filtros?.estados ?? [];
  const consolidaciones = consulta.consolidaciones.datos ?? {};
  const cambiar = (establecer) => (valor) => { establecer(valor); establecerPagina(1); };
  const limpiar = () => { establecerTexto(''); establecerCarrera('TODAS'); establecerEstadoTrabajo('TODOS'); establecerPeriodo(null); establecerPagina(1); };
  return (
    <div className="seguimiento-api-page">
      <EncabezadoPagina eyebrow="Consulta académica" title="Consulta e historial" description="Busque expedientes, evaluaciones y resultados." breadcrumbs={[{ etiqueta: 'Inicio', to: '/dashboard' }, { etiqueta: 'Consulta' }]} actions={<Link className="button button-outline" to="/rubricas-y-actas">Rúbricas y actas</Link>} />
      {consulta.estado !== 'error' && <AvisoConsolidacion recurso={consulta.consolidaciones} alReintentar={consulta.recargar} />}
      {consulta.estado === 'cargando' ? <Cargando /> : consulta.estado === 'error' ? <ErrorRecurso recurso={consulta} alReintentar={consulta.recargar} nombre="trabajos" /> : (
        <>
          <section className="seguimiento-api-section seguimiento-api-filters" aria-label="Filtros de Consulta e historial">
            <div className="field"><label htmlFor="consulta-api-buscar"><Search size={16} aria-hidden="true" /> Código, trabajo, estudiante, tutor o período</label><input id="consulta-api-buscar" className="input" type="search" value={texto} onChange={(evento) => cambiar(establecerTexto)(evento.target.value)} placeholder="Buscar en expedientes" /></div>
            <div className="field"><label htmlFor="consulta-api-carrera">Carrera</label><select id="consulta-api-carrera" className="select" value={carrera} onChange={(evento) => cambiar(establecerCarrera)(evento.target.value)}><option value="TODAS">Todas</option>{carrerasApi.carreras.map((c) => <option key={c.id} value={c.codigo}>{c.nombre} ({c.codigo})</option>)}</select></div>
            <div className="field"><label htmlFor="consulta-api-estado">Estado del trabajo</label><select id="consulta-api-estado" className="select" value={estadoTrabajo} onChange={(evento) => cambiar(establecerEstadoTrabajo)(evento.target.value)}><option value="TODOS">Todos</option>{estadosDisponibles.map((estado) => <option key={estado} value={estado}>{etiquetaEstadoTrabajo(estado)}</option>)}</select></div>
            <FiltroPeriodo id="consulta-api-periodo" periodo={periodo} filtros={consulta.filtros} alCambiar={cambiar(establecerPeriodo)} />
            <p role="status">{consulta.actualizando ? 'Actualizando…' : `${consulta.paginacion?.total ?? 0} trabajo(s) · ${registros.length} estudiante(s) en esta página`}</p>
          </section>
          {registros.length ? <section className="seguimiento-api-section" aria-labelledby="consulta-api-expedientes"><header className="seguimiento-api-section-heading"><div><h2 id="consulta-api-expedientes">Expedientes y evaluaciones</h2><p>Los resultados aparecen cuando todas las evaluaciones requeridas están cerradas y completas.</p></div></header><div className="table-wrap"><table className="data-table responsive-table seguimiento-api-table"><caption className="sr-only">Estudiantes y trabajos</caption><thead><tr><th>Estudiante</th><th>Trabajo</th><th>Carrera · modalidad · período</th><th>Estado académico</th><th>Resultado</th><th>Enlaces</th></tr></thead><tbody>{registros.map(({ trabajo, estudiante }) => { const consolidacion = obtenerConsolidacion(consolidaciones, trabajo.id); const resultado = obtenerResultadoEstudiante(consolidaciones, trabajo.id, estudiante.id); const pendientes = resultado ? datosPendientes({ estudiantes: [resultado] }) : []; return <tr key={`${trabajo.id}-${estudiante.id}`}><td data-label="Estudiante"><strong>{nombrePersona(estudiante)}</strong></td><td data-label="Trabajo"><strong>{trabajo.titulo}</strong>{codigoVisibleTrabajo(trabajo.codigo) && <span className="cell-subtitle">{codigoVisibleTrabajo(trabajo.codigo)}</span>}</td><td data-label="Carrera y período">{trabajo.codigoCarrera} · {trabajo.modalidad} · {trabajo.periodo}</td><td data-label="Estado académico"><InsigniaEstado estado={etiquetaEstadoTrabajo(trabajo.estado)} tono="neutral" />{resultado && <span className="seguimiento-api-block">{etiquetaEstadoResultado(resultado.estado)}</span>}{resultado && resultado.estado !== 'RESULTADO_COMPLETO' && pendientes.map((pendiente) => <small className="seguimiento-api-block" key={`${pendiente.etapa}-${pendiente.posicion}`}>{pendiente.etapa}: evaluador {pendiente.posicion} pendiente ({pendiente.causa === 'SIN_EVALUACION' ? 'sin evaluación' : 'sin cerrar'})</small>)}{!resultado && <span className="seguimiento-api-block">{consolidacion ? 'Sin consolidación individual' : 'Evaluación dinámica no disponible'}</span>}</td><td data-label="Resultado">{resultado?.resultadoFinal ? <strong>{resultado.resultadoFinal.calificacion} / {resultado.resultadoFinal.calificacionMaxima}</strong> : '—'}</td><td data-label="Enlaces"><div className="seguimiento-api-links"><EnlaceConsulta className="button button-outline" to={`/trabajos/${trabajo.id}`}>Expediente</EnlaceConsulta>{resultado && <EnlaceConsulta className="button button-outline" to={`/resultados/${trabajo.id}/${estudiante.id}`}>Evaluaciones y resultado</EnlaceConsulta>}<Link className="button button-outline" to={`/rubricas-y-actas?trabajoId=${encodeURIComponent(trabajo.id)}&estudianteId=${encodeURIComponent(estudiante.id)}`}>Rúbricas y actas</Link></div></td></tr>; })}</tbody></table></div><Paginador paginacion={consulta.paginacion} alCambiar={establecerPagina} deshabilitado={consulta.actualizando} etiqueta="Páginas de expedientes" /></section> : (
            <section className="seguimiento-api-section" aria-labelledby="consulta-api-expedientes">
              <header className="seguimiento-api-section-heading"><div><h2 id="consulta-api-expedientes">Expedientes y evaluaciones</h2><p>Los resultados aparecen cuando todas las evaluaciones requeridas están cerradas y completas.</p></div></header>
              <EstadoVacio title="No se encontraron expedientes" description="Cambie los filtros o el período para consultar otros trabajos." accion={<button className="button button-outline" type="button" onClick={limpiar}>Limpiar filtros</button>} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
