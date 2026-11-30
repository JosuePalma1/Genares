import { useEffect, useMemo, useRef, useState } from 'react';
import { calcularCohortes } from '../../domain/cohortes';
import { DialogoGenares } from '../components/dialogos';
import { AlertaInstitucional, EncabezadoPagina, EstadoVacio } from '../components/interfaz';
import { ModalFormularioCatalogo } from '../components/ModalFormularioCatalogo';
import { ResumenCohortes } from '../components/ResumenCohortes';
import { cargarCapacidadesCohortes, consultarRevisionesCohortes, guardarRevisionCohortes, resolverFilasRevisadas } from '../services/revisionesCohortesApi';
import './seguimientoApi.css';
import './cohortes.css';

const CORTE_SEGUIMIENTO = '2026-1';
const TIPOS = [
  ['todos', 'Todos los tipos'],
  ['regular', 'Ingreso regular'],
  ['homologacion_externa', 'Homologación externa'],
  ['homologacion_interna', 'Homologación interna'],
  ['cambio_carrera', 'Cambio de carrera'],
  ['sin_clasificar', 'Tipo por verificar'],
];
const TIPOS_REVISION = TIPOS.slice(1, -1);
const formatearNumero = new Intl.NumberFormat('es-EC');
const formatearTasa = new Intl.NumberFormat('es-EC', {
  style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2,
});

export function agruparReporteCohortes(resultado, ingreso, tipo) {
  const grupos = new Map();
  for (const estudiante of resultado.estudiantes) {
    const { periodoIngreso, tipoIngreso } = estudiante;
    if (ingreso !== 'todos' && periodoIngreso !== ingreso) continue;
    if (tipo !== 'todos' && (tipoIngreso ?? 'sin_clasificar') !== tipo) continue;
    if (!grupos.has(periodoIngreso)) grupos.set(periodoIngreso, []);
    grupos.get(periodoIngreso).push(estudiante);
  }
  const cohortes = new Map(resultado.cohortes.map((cohorte) => [cohorte.periodoIngreso, cohorte]));
  const permiteTasa = ['todos', 'regular', 'sin_clasificar'].includes(tipo);
  return [...grupos].sort(([a], [b]) => (a ?? '9999').localeCompare(b ?? '9999')).map(([periodoIngreso, filas]) => {
    const regulares = filas.filter(({ elegibilidad }) => elegibilidad === 'regular');
    const plazos = { dentro: 0, depende_de_malla: 0, fuera: 0 };
    const estados = { en_curso: 0, desercion: 0, permanencia: 0, por_verificar: 0 };
    for (const { estado, plazo } of regulares) {
      if (estado === 'graduado') plazos[plazo] += 1;
      if (Object.hasOwn(estados, estado)) estados[estado] += 1;
    }
    const elegibilidadPendiente = filas.filter(({ elegibilidad }) => elegibilidad === 'por_verificar').length;
    const resumen = ['todos', 'regular'].includes(tipo) ? cohortes.get(periodoIngreso) : null;
    return {
      periodoIngreso, filas: filas.length, ingresosRegulares: regulares.length, plazos, estados,
      graduaciones: filas.filter(({ estado, duplicadoConciliado }) => estado === 'graduado' && !duplicadoConciliado).length,
      graduacionesRegulares: plazos.dentro + plazos.depende_de_malla + plazos.fuera,
      elegibilidadPendiente,
      aplicaTasa: permiteTasa && (regulares.length > 0 || elegibilidadPendiente > 0),
      tasa: resumen?.tasa ?? null,
      enCurso: resumen?.enCurso ?? false,
      filasPendientes: filas.filter(({ elegibilidad }) => elegibilidad === 'por_verificar').map(({ fila }) => fila),
    };
  });
}

export function TablaCohortes({ filas, alRevisar }) {
  if (!filas.length) return <EstadoVacio title="Sin coincidencias" description="Cambia el período de ingreso o el tipo de estudiante." />;
  return (
    <div className="table-wrap" role="region" aria-label="Resultados de cohortes" tabIndex={0}>
      <table className="data-table responsive-table seguimiento-api-table cohortes-tabla">
        <caption className="sr-only">Resultados de cohortes de TI por período de ingreso</caption>
        <thead><tr>
          <th scope="col">Ingreso</th>
          <th scope="col">Registros</th>
          <th scope="col">Regulares incluidos</th>
          <th scope="col">Graduaciones informadas</th>
          <th scope="col">Plazo de regulares</th>
          <th scope="col">Matrícula de regulares</th>
          <th scope="col">Tasa de cohorte buena</th>
        </tr></thead>
        <tbody>{filas.map(({ periodoIngreso, filas: total, ingresosRegulares, graduaciones, graduacionesRegulares,
          elegibilidadPendiente, plazos, estados, tasa, aplicaTasa, enCurso, filasPendientes }) => (
          <tr key={periodoIngreso ?? 'sin-periodo'}>
            <td data-label="Ingreso"><strong>{periodoIngreso ?? 'Sin período válido'}</strong></td>
            <td data-label="Registros">{formatearNumero.format(total)}{elegibilidadPendiente > 0 && (
              alRevisar
                ? <button type="button" className="cohortes-revisar" onClick={() => alRevisar({ periodoIngreso, filasPendientes })}>
                  {elegibilidadPendiente} con elegibilidad por verificar
                </button>
                : <span className="cell-subtitle">{elegibilidadPendiente} con elegibilidad por verificar</span>
            )}</td>
            <td data-label="Regulares incluidos">{formatearNumero.format(ingresosRegulares)}</td>
            <td data-label="Graduaciones informadas">
              {formatearNumero.format(graduaciones)}
              {graduaciones !== graduacionesRegulares && (
                <span className="cell-subtitle">{formatearNumero.format(graduacionesRegulares)} de ingresos regulares incluidos</span>
              )}
            </td>
            <td data-label="Plazo de regulares">{ingresosRegulares ? <>
              <span>{plazos.dentro} dentro del plazo</span>
              <span>{plazos.depende_de_malla} dependen de malla</span>
              <span>{plazos.fuera} fuera del plazo</span>
            </> : 'No aplica'}</td>
            <td data-label="Matrícula de regulares">{ingresosRegulares ? <>
              {estados.en_curso > 0 && <span>{estados.en_curso} {estados.en_curso === 1 ? 'activo regular' : 'activos regulares'}</span>}
              <span>{estados.desercion} {estados.desercion === 1 ? 'deserción confirmada' : 'deserciones confirmadas'}</span>
              <span>{estados.permanencia} {estados.permanencia === 1 ? 'reingreso confirmado' : 'reingresos confirmados'}</span>
              <span>{estados.por_verificar} por verificar</span>
            </> : 'No aplica'}</td>
            <td data-label="Tasa de cohorte buena">{aplicaTasa
              ? enCurso ? 'En curso' : tasa === null ? 'Por verificar' : formatearTasa.format(tasa)
              : 'No aplica'}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function casosPorRevisar(registros, filasPendientes) {
  const pendientes = new Set(filasPendientes);
  const cedulas = new Set(registros.filter(({ fila }) => pendientes.has(fila)).map(({ cedula }) => cedula));
  const casos = new Map([...cedulas].map((cedula) => [cedula, []]));
  for (const registro of registros) casos.get(registro.cedula)?.push(registro);
  return [...casos];
}

function RevisionElegibilidad({ periodo, casos, guardando, alCerrar, alGuardar }) {
  const [cedulaElegida, establecerCedula] = useState(casos[0][0]);
  const [filaElegida, establecerFila] = useState('');
  const [tipo, establecerTipo] = useState('');
  const registros = casos.find(([cedula]) => cedula === cedulaElegida)[1];

  return (
    <ModalFormularioCatalogo abierto titulo="Revisar elegibilidad" etiquetaSeccion={periodo ?? 'Sin período válido'}
      descripcion="Elige el período de ingreso y confirma la vía. La decisión se guardará por cédula para futuras cargas."
      guardando={guardando} textoGuardar="Guardar revisión" deshabilitarGuardar={!filaElegida || !tipo} alCerrar={alCerrar}
      alEnviar={(evento) => { evento.preventDefault(); alGuardar(cedulaElegida, { fila: Number(filaElegida), tipoIngreso: tipo }); }}>
      <div className="field">
        <label htmlFor="cohortes-revision-caso">Registro por revisar</label>
        <select className="select" id="cohortes-revision-caso" data-enfoque-inicial value={cedulaElegida} onChange={(evento) => {
          establecerCedula(evento.target.value);
          establecerFila('');
          establecerTipo('');
        }}>
          {casos.map(([cedula, filas]) => <option key={cedula} value={cedula}>Cédula terminada en {cedula.slice(-4)} · fila {filas[0].fila}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="cohortes-revision-fila">Fila de ingreso que se contará</label>
        <select className="select" id="cohortes-revision-fila" value={filaElegida} onChange={(evento) => {
          establecerFila(evento.target.value);
          establecerTipo(registros.find(({ fila }) => fila === Number(evento.target.value))?.tipoIngreso ?? '');
        }}>
          <option value="">Seleccionar fila</option>
          {registros.map(({ fila, periodoIngreso, periodoGraduacion, tipoOriginal }) => (
            <option key={fila} value={fila} disabled={!periodoIngreso || registros.filter((registro) => registro.periodoIngreso === periodoIngreso).length > 1}>
              Fila {fila} · {periodoIngreso ?? 'Período inválido'} · {tipoOriginal || 'Tipo vacío'}
              {periodoGraduacion ? ` · Graduación ${periodoGraduacion}` : ''}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="cohortes-revision-tipo">Vía de ingreso confirmada</label>
        <select className="select" id="cohortes-revision-tipo" value={tipo} onChange={(evento) => establecerTipo(evento.target.value)}>
          <option value="">Seleccionar vía de ingreso</option>
          {TIPOS_REVISION.map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
        </select>
      </div>
    </ModalFormularioCatalogo>
  );
}

function ReporteCohortes({ puedeRevisar }) {
  const [listado, establecerListado] = useState(null);
  const [padrones, establecerPadrones] = useState({});
  const [revisiones, establecerRevisiones] = useState(() => new Map());
  const [ultimaRevision, establecerUltimaRevision] = useState(null);
  const [revisionAbierta, establecerRevisionAbierta] = useState(null);
  const [errorRevisiones, establecerErrorRevisiones] = useState(false);
  const [guardandoRevision, establecerGuardandoRevision] = useState(false);
  const [cargando, establecerCargando] = useState(false);
  const [cargandoPadron, establecerCargandoPadron] = useState(false);
  const [periodoCorte, establecerCorte] = useState(CORTE_SEGUIMIENTO);
  const [ingreso, establecerIngreso] = useState('todos');
  const [tipo, establecerTipo] = useState('todos');
  const montado = useRef(false);
  const selectorArchivo = useRef(null);
  const selectorPadron = useRef(null);
  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);
  const padron = padrones[periodoCorte];
  const resultado = useMemo(
    () => listado ? calcularCohortes(listado.registros, {
      periodoCorte, fuenteExcel: true, matriculadosAlCorte: padron?.cedulas,
      revisiones: resolverFilasRevisadas(listado.registros, revisiones),
    }) : null,
    [listado, periodoCorte, padron, revisiones],
  );
  const filas = useMemo(() => resultado ? agruparReporteCohortes(resultado, ingreso, tipo) : [], [resultado, ingreso, tipo]);

  async function cargarArchivo(evento) {
    const archivo = evento.currentTarget.files?.[0];
    evento.currentTarget.value = '';
    if (!archivo) return;
    establecerCargando(true);
    try {
      const { importarCohortesExcel } = await import('../../infrastructure/repositories/importarCohortesExcel');
      const { registros } = await importarCohortesExcel(archivo);
      if (!montado.current) return;
      let guardadas;
      try {
        guardadas = await consultarRevisionesCohortes(registros);
      } catch {
        guardadas = null;
      }
      if (!montado.current) return;
      const periodos = [...new Set([CORTE_SEGUIMIENTO, ...registros.flatMap(
        ({ periodoIngreso, periodoGraduacion, ultimoPeriodoObservado, matriculasAlCorte }) =>
          [periodoIngreso, periodoGraduacion, ultimoPeriodoObservado, ...Object.keys(matriculasAlCorte ?? {})],
      ).filter(Boolean)])].sort().reverse();
      establecerListado({
        nombre: archivo.name,
        registros: registros.map(({ original, ...registro }) => ({ ...registro, tipoOriginal: original.tipo })),
        periodos,
      });
      establecerPadrones({});
      establecerRevisiones(guardadas ?? new Map());
      establecerUltimaRevision(null);
      establecerErrorRevisiones(!guardadas);
      establecerCorte(CORTE_SEGUIMIENTO);
      establecerIngreso('todos');
      establecerTipo('todos');
      void DialogoGenares.fire(guardadas ? {
        icon: 'success', title: 'Excel leído', text: `Se leyeron ${formatearNumero.format(registros.length)} filas.`,
      } : {
        icon: 'warning', title: 'Excel leído con revisiones pendientes de cargar',
        text: 'No se pudieron recuperar las revisiones guardadas. Vuelve a cargar el Excel cuando se restablezca el acceso.',
      });
    } catch (error) {
      if (montado.current) void DialogoGenares.fire({
        icon: 'error', title: 'No se pudo cargar el Excel', text: error.message,
      });
    } finally {
      if (montado.current) establecerCargando(false);
    }
  }

  async function cargarPadron(evento) {
    const archivos = Array.from(evento.currentTarget.files ?? []);
    evento.currentTarget.value = '';
    if (!archivos.length) return;
    const corte = periodoCorte;
    establecerCargandoPadron(true);
    try {
      const { importarMatriculadosCorteExcel } = await import('../../infrastructure/repositories/importarCohortesExcel');
      const listados = await Promise.all(archivos.map((archivo) => importarMatriculadosCorteExcel(archivo, corte)));
      const cedulas = new Set(listados.flatMap((listado) => [...listado]));
      if (!listado.registros.some(({ cedula }) => cedulas.has(cedula))) {
        throw new Error('El listado no contiene cédulas que coincidan con el Excel de TI.');
      }
      if (!montado.current) return;
      const { isConfirmed } = await DialogoGenares.fire({
        icon: 'question',
        title: '¿El listado de matrícula está completo?',
        text: `Confirma que incluye a todos los matriculados de TI en ${corte}, de primero a octavo nivel y egresados matriculados en titulación.`,
        showCancelButton: true,
        confirmButtonText: 'Sí, está completo',
        cancelButtonText: 'Cancelar',
      });
      if (!isConfirmed || !montado.current) return;
      establecerPadrones((previos) => ({
        ...previos, [corte]: { nombre: archivos.map(({ name }) => name).join(' + '), cedulas },
      }));
      void DialogoGenares.fire({ icon: 'success', title: 'Matrícula del corte leída', text: `Se leyeron ${formatearNumero.format(cedulas.size)} cédulas para ${corte}.` });
    } catch (error) {
      if (montado.current) void DialogoGenares.fire({
        icon: 'error', title: 'No se pudo cargar la matrícula del corte', text: error.message,
      });
    } finally {
      if (montado.current) establecerCargandoPadron(false);
    }
  }

  async function aplicarRevision(cedula, revision) {
    const periodoIngreso = listado.registros.find(({ fila }) => fila === revision.fila)?.periodoIngreso;
    const previa = revisiones.get(cedula);
    establecerGuardandoRevision(true);
    try {
      const guardada = await guardarRevisionCohortes(cedula, { periodoIngreso, tipoIngreso: revision.tipoIngreso }, previa?.version ?? 0);
      if (!montado.current) return;
      establecerRevisiones((anteriores) => new Map(anteriores).set(cedula, guardada));
      establecerUltimaRevision({ cedula, previa, version: guardada.version });
      establecerRevisionAbierta(null);
      void DialogoGenares.fire({ icon: 'success', title: 'Revisión guardada', text: 'El reporte se recalculó con la decisión confirmada.' });
    } catch (error) {
      if (montado.current) void DialogoGenares.fire({ icon: 'error', title: 'La revisión no se guardó', text: error.message });
    } finally {
      if (montado.current) establecerGuardandoRevision(false);
    }
  }

  async function deshacerRevision() {
    const { cedula, previa, version } = ultimaRevision;
    establecerGuardandoRevision(true);
    try {
      const guardada = await guardarRevisionCohortes(cedula, previa, version);
      if (!montado.current) return;
      establecerRevisiones((anteriores) => new Map(anteriores).set(cedula, guardada));
      establecerUltimaRevision(null);
      void DialogoGenares.fire({ icon: 'info', title: 'Revisión deshecha', text: 'El servidor restauró la decisión anterior.' });
    } catch (error) {
      if (montado.current) void DialogoGenares.fire({ icon: 'error', title: 'No se pudo deshacer la revisión', text: error.message });
    } finally {
      if (montado.current) establecerGuardandoRevision(false);
    }
  }

  return <>
    <section className="seguimiento-api-section" aria-labelledby="cohortes-archivo">
      <h2 id="cohortes-archivo">Excel de matriculados de TI</h2>
      <button type="button" className="button button-primary" disabled={cargando || cargandoPadron || guardandoRevision} onClick={() => selectorArchivo.current?.click()}>
        {listado ? 'Cambiar Excel' : 'Seleccionar archivo .xlsx'}
      </button>
      <input ref={selectorArchivo} id="cohortes-excel" type="file" accept=".xlsx" hidden disabled={cargando} onChange={cargarArchivo} />
      <p role="status">{cargando ? 'Leyendo Excel…' : listado ? `${listado.nombre} · ${formatearNumero.format(listado.registros.length)} filas` : 'El archivo se procesa en este navegador.'}</p>
    </section>
    {resultado && <section className="seguimiento-api-section cohortes-resultados" aria-labelledby="cohortes-resultados">
      <div className="cohortes-encabezado">
        <h2 id="cohortes-resultados">Indicadores por cohorte</h2>
        <a className="button button-outline" href="#cohortes-detalle">Ver detalle</a>
      </div>
      <div className="cohortes-filtros">
        <div className="field"><label htmlFor="cohortes-corte">Período de corte</label>
          <select className="select" id="cohortes-corte" disabled={cargandoPadron} value={periodoCorte} onChange={(evento) => { establecerCorte(evento.target.value); establecerIngreso('todos'); }}>
            {listado.periodos.map((periodo) => <option key={periodo}>{periodo}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="cohortes-ingreso">Período de ingreso</label>
          <select className="select" id="cohortes-ingreso" value={ingreso} onChange={(evento) => establecerIngreso(evento.target.value)}>
            <option value="todos">Todos los períodos</option>
            {resultado.cohortes.map(({ periodoIngreso }) => <option key={periodoIngreso}>{periodoIngreso}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="cohortes-tipo">Tipo de estudiante</label>
          <select className="select" id="cohortes-tipo" value={tipo} onChange={(evento) => establecerTipo(evento.target.value)}>
            {TIPOS.map(([valor, etiqueta]) => <option key={valor} value={valor}>{etiqueta}</option>)}
          </select>
        </div>
      </div>
      <div className="cohortes-padron">
        <button type="button" className="button button-outline" disabled={cargando || cargandoPadron} onClick={() => selectorPadron.current?.click()}>
          {padron ? 'Cambiar matriculados del período de corte' : 'Subir matriculados del período de corte'}
        </button>
        <input ref={selectorPadron} type="file" accept=".xlsx" multiple hidden disabled={cargando || cargandoPadron} onChange={cargarPadron} />
        <p role="status">{cargandoPadron ? 'Leyendo listado…' : padron
          ? `${padron.nombre} · ${formatearNumero.format(padron.cedulas.size)} matriculados en ${periodoCorte}`
          : `Selecciona los listados de TI de ${periodoCorte}. Si titulación viene en otro archivo, selecciónalo junto con el de niveles.`}</p>
      </div>
      <ResumenCohortes filas={filas} seleccionarIngreso={ingreso === 'todos' ? establecerIngreso : undefined} />
      <AlertaInstitucional titulo="Criterios del reporte">
        La tasa aparece al completar la duración base de la malla y se actualiza durante los 3 semestres de gracia. Sin pensum informado, se aplican 9 semestres desde 2018-1 hasta 2021-2 y 8 desde 2022-1. Los estados de matrícula sin evidencia quedan por verificar.
      </AlertaInstitucional>
      <h3 id="cohortes-detalle" className="cohortes-detalle" tabIndex={-1}>Detalle por período de ingreso</h3>
      <p className="sr-only" role="status">{formatearNumero.format(filas.reduce((total, fila) => total + fila.filas, 0))} registros para los filtros seleccionados</p>
      {errorRevisiones && <p role="status">Revisiones guardadas no disponibles. Vuelve a cargar el Excel para recuperar las decisiones.</p>}
      {puedeRevisar && ultimaRevision && (
        <button type="button" className="button button-outline" disabled={guardandoRevision || cargando} onClick={deshacerRevision}>Deshacer última revisión</button>
      )}
      <TablaCohortes filas={filas} alRevisar={puedeRevisar && !errorRevisiones ? ({ periodoIngreso, filasPendientes }) => {
        const casos = casosPorRevisar(listado.registros, filasPendientes);
        if (casos.length) establecerRevisionAbierta({ periodo: periodoIngreso, casos });
      } : undefined} />
    </section>}
    {revisionAbierta && <RevisionElegibilidad {...revisionAbierta} guardando={guardandoRevision}
      alCerrar={() => establecerRevisionAbierta(null)} alGuardar={aplicarRevision} />}
  </>;
}

export default function PaginaCohortes() {
  const [acceso, establecerAcceso] = useState(null);
  const [intento, establecerIntento] = useState(0);
  useEffect(() => {
    const controlador = new AbortController();
    cargarCapacidadesCohortes({ signal: controlador.signal }).then(
      (capacidades) => { if (!controlador.signal.aborted) establecerAcceso(capacidades); },
      (error) => {
        if (!controlador.signal.aborted) establecerAcceso({ error: [401, 403].includes(error?.status) ? 'restringido' : 'no-disponible' });
      },
    );
    return () => controlador.abort();
  }, [intento]);
  return (
    <div className="seguimiento-api-page">
      <EncabezadoPagina
        title="Cohortes de TI"
        description="Graduación, deserción y permanencia de Tecnologías de la Información."
        breadcrumbs={[{ etiqueta: 'Inicio', to: '/dashboard' }, { etiqueta: 'Seguimiento' }, { etiqueta: 'Cohortes de TI' }]}
      />
      {!acceso && <p className="seguimiento-api-status" role="status">Comprobando el acceso al reporte…</p>}
      {acceso?.error === 'restringido' && <EstadoVacio title="Reporte restringido" description="Se requiere un perfil autorizado para Cohortes de TI." />}
      {acceso?.error === 'no-disponible' && (
        <section className="seguimiento-api-section" aria-label="Acceso al reporte">
          <p role="alert">No se pudo comprobar el acceso al reporte.</p>
          <button type="button" className="button button-outline" onClick={() => { establecerAcceso(null); establecerIntento((valor) => valor + 1); }}>
            Reintentar
          </button>
        </section>
      )}
      {acceso && !acceso.error && <ReporteCohortes puedeRevisar={acceso.puedeRevisar} />}
    </div>
  );
}
