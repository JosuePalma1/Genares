import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';
import { Link } from 'react-router-dom';
import { referenciaTrabajo } from '../../domain/etiquetasAcademicas';
import { fechaHoyInstitucional } from '../../domain/horarioProgramacion';
import { listarProgramacionesApi } from '../services/programacionesApi';
import { ModalFormularioCatalogo } from './ModalFormularioCatalogo';
import { EnlaceConsulta } from './interfaz';

const DIAS_SEMANA = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const ESTADOS_SESION = {
  PROGRAMADA: 'Programada',
  EN_CURSO_O_PENDIENTE: 'En curso o pendiente',
  FINALIZADA: 'Finalizada',
  CANCELADA: 'Cancelada',
};
const formatoMes = new Intl.DateTimeFormat('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const formatoDia = new Intl.DateTimeFormat('es-EC', { dateStyle: 'full', timeZone: 'UTC' });
const fechaIso = (fecha) => fecha.toISOString().slice(0, 10);
const fechaUtc = (fecha) => new Date(`${fecha}T00:00:00Z`);

function estadoSesion(sesion) {
  const estado = sesion.estadoCronograma ?? sesion.estado;
  return estado === 'EN_SUSTENTACION' ? 'EN_CURSO_O_PENDIENTE' : estado;
}

function ModalSustentacionesDelDia({ fecha, sesiones, alCerrar }) {
  return (
    <ModalFormularioCatalogo abierto titulo={formatoDia.format(fechaUtc(fecha))} etiquetaSeccion="Sustentaciones del día"
      className="inicio-detalle-modal" alCerrar={alCerrar}
      acciones={<button className="button button-outline" type="button" onClick={alCerrar}>Cerrar</button>}>
      {sesiones.length ? (
        <ul className="inicio-detalle-expedientes" aria-label="Sustentaciones del día">
          {sesiones.map((sesion) => (
            <li key={sesion.id}>
              <div>
                <strong>{referenciaTrabajo(sesion.trabajo)}</strong>
                <small><time dateTime={`${fecha}T${sesion.horaProgramada}`}>{sesion.horaProgramada}</time> · {sesion.sala} · {sesion.carrera.nombre}</small>
                <small>{ESTADOS_SESION[estadoSesion(sesion)]}</small>
              </div>
              <EnlaceConsulta className="button button-outline" to={`/trabajos/${sesion.idTrabajo}`} vistaIndependiente>Abrir expediente</EnlaceConsulta>
            </li>
          ))}
        </ul>
      ) : <p>No hay sustentaciones programadas para este día.</p>}
    </ModalFormularioCatalogo>
  );
}

export function CalendarioProgramacionesInicio({ periodo, total, carreraId, actualizando }) {
  const hoy = fechaHoyInstitucional();
  const [mes, establecerMes] = useState(() => hoy.slice(0, 7));
  const [seleccion, establecerSeleccion] = useState(null);
  const [consulta, establecerConsulta] = useState(null);
  const [intento, establecerIntento] = useState(0);
  const desde = `${mes}-01`;
  const inicio = fechaUtc(desde);
  const anio = inicio.getUTCFullYear();
  const numeroMes = inicio.getUTCMonth();
  const fin = new Date(Date.UTC(anio, numeroMes + 1, 0));
  const hasta = fechaIso(fin);
  const clave = `${mes}:${periodo}:${carreraId ?? ''}:${intento}`;
  const actual = consulta?.clave === clave ? consulta : null;
  const porDiaVisible = actual ? actual.porDia : consulta?.porDia;

  useEffect(() => {
    const controlador = new AbortController();
    listarProgramacionesApi({ desde, hasta, carreraId }, { signal: controlador.signal }).then(({ elementos }) => {
      if (controlador.signal.aborted) return;
      const porDia = new Map();
      for (const sesion of elementos) {
        if ((periodo !== 'TODOS' && sesion.periodo.codigo !== periodo) || (carreraId && sesion.carrera.id !== carreraId)) continue;
        const fecha = sesion.fechaProgramada;
        if (!porDia.has(fecha)) porDia.set(fecha, []);
        porDia.get(fecha).push(sesion);
      }
      establecerConsulta({ clave, porDia });
    }).catch(() => {
      if (!controlador.signal.aborted) establecerConsulta({ clave, error: true });
    });
    return () => controlador.abort();
  }, [desde, hasta, periodo, carreraId, clave]);

  function cambiarMes(desplazamiento) {
    establecerSeleccion(null);
    establecerMes(fechaIso(new Date(Date.UTC(anio, numeroMes + desplazamiento, 1))).slice(0, 7));
  }

  return (
    <section className="seguimiento-api-section" aria-labelledby="dashboard-api-agenda">
      <header className="inicio-calendario-cabecera">
        <h2 id="dashboard-api-agenda">Programaciones</h2>
        <Link to={carreraId ? `/cronograma?${new URLSearchParams({ carreraId })}` : '/cronograma'} target="_blank" rel="noopener noreferrer" className="button button-outline button-sm">
          Abrir cronograma <ExternalLink size={14} aria-hidden="true" /><span className="sr-only"> (nueva pestaña)</span>
        </Link>
      </header>
      <p className="inicio-calendario-total">{total > 0
        ? `${total} ${total === 1 ? 'programación registrada' : 'programaciones registradas'} en el período.`
        : 'No hay programaciones registradas en el período.'}</p>
      <div className="inicio-calendario-mes">
        <button type="button" className="button button-outline button-sm" aria-label="Mes anterior" onClick={() => cambiarMes(-1)}><ChevronLeft size={17} aria-hidden="true" /></button>
        <h3 aria-live="polite">{formatoMes.format(inicio)}</h3>
        <button type="button" className="button button-outline button-sm" aria-label="Mes siguiente" onClick={() => cambiarMes(1)}><ChevronRight size={17} aria-hidden="true" /></button>
        <button type="button" className="button button-outline button-sm inicio-calendario-hoy" onClick={() => establecerMes(hoy.slice(0, 7))}>Hoy</button>
      </div>
      {actual?.error && <div role="alert" className="seguimiento-api-error">
        <strong>No fue posible cargar las sustentaciones.</strong>
        <button className="button button-outline button-sm" type="button" onClick={() => establecerIntento((valor) => valor + 1)}>Reintentar</button>
      </div>}
      <div className="inicio-calendario-cuadricula" aria-busy={!actual}>
        {!actual && !actualizando && <span className="inicio-cargando" role="status">Cargando…</span>}
        {DIAS_SEMANA.map((etiqueta) => <span key={etiqueta} className="inicio-calendario-semana" aria-hidden="true">{etiqueta}</span>)}
        {Array.from({ length: fin.getUTCDate() }, (_, indice) => {
          const dia = indice + 1;
          const fecha = `${mes}-${String(dia).padStart(2, '0')}`;
          const sesiones = porDiaVisible?.get(fecha) ?? [];
          const cantidad = sesiones.length;
          const nombre = formatoDia.format(fechaUtc(fecha));
          const estados = [...new Set(sesiones.map(estadoSesion))];
          return (
            <button key={fecha} type="button" data-fecha={fecha} className="inicio-calendario-dia"
              style={dia === 1 ? { gridColumnStart: ((inicio.getUTCDay() + 6) % 7) + 1 } : undefined}
              aria-current={fecha === hoy ? 'date' : undefined} aria-haspopup="dialog"
              aria-label={`${nombre}, ${cantidad} ${cantidad === 1 ? 'sustentación' : 'sustentaciones'}`}
              aria-disabled={!actual?.porDia || undefined}
              onClick={actual?.porDia ? () => establecerSeleccion({ fecha, sesiones, clave }) : undefined}>
              <span>{dia}</span>
              {estados.length > 0 && (
                <span className="inicio-calendario-puntos" aria-hidden="true">
                  {estados.map((estado) => <span key={estado} className="inicio-calendario-punto" data-estado={estado} />)}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <ul className="inicio-calendario-leyenda" aria-label="Estados de las sustentaciones">
        {Object.entries(ESTADOS_SESION).map(([estado, etiqueta]) => (
          <li key={estado}><span className="inicio-calendario-punto" data-estado={estado} aria-hidden="true" />{etiqueta}</li>
        ))}
      </ul>
      {seleccion?.clave === clave && (
        <ModalSustentacionesDelDia fecha={seleccion.fecha} sesiones={seleccion.sesiones} alCerrar={() => establecerSeleccion(null)} />
      )}
    </section>
  );
}
