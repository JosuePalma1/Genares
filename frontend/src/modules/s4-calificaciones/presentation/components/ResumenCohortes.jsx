import { ArrowUpRight, GraduationCap, Layers3, Timer, UsersRound } from 'lucide-react';

const numero = new Intl.NumberFormat('es-EC');
const porcentaje = new Intl.NumberFormat('es-EC', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });

function Indicador({ titulo, valor, detalle, Icono, tono }) {
  return (
    <div className={`cohortes-indicador cohortes-indicador--${tono}`}>
      <dt><Icono size={19} aria-hidden="true" />{titulo}</dt>
      <dd>{numero.format(valor)}<small>{detalle}</small></dd>
    </div>
  );
}

function TasasPorCohorte({ filas, seleccionarIngreso }) {
  const cohortes = filas.filter(({ periodoIngreso, aplicaTasa }) => periodoIngreso && aplicaTasa);
  const disponibles = cohortes.filter(({ tasa }) => tasa !== null);
  const enCurso = cohortes.filter((fila) => fila.enCurso);
  const porVerificar = cohortes.length - disponibles.length - enCurso.length;
  return (
    <figure className="cohortes-panel cohortes-tasas">
      <figcaption>
        <h3>Tasa de cohorte buena</h3>
        <p>Graduados regulares dentro del plazo sobre ingresos regulares incluidos.</p>
      </figcaption>
      {disponibles.length > 0 && (
        <ul className="cohortes-barras">
          {disponibles.map(({ periodoIngreso, tasa }) => (
            <li key={periodoIngreso}>
              {seleccionarIngreso
                ? <button type="button" onClick={() => seleccionarIngreso(periodoIngreso)} aria-label={`Consultar cohorte ${periodoIngreso}`}>
                  {periodoIngreso}<ArrowUpRight size={13} aria-hidden="true" />
                </button>
                : <span>{periodoIngreso}</span>}
              <span className="cohortes-barra-pista" aria-hidden="true">
                <span style={{ width: `${tasa * 100}%` }} />
              </span>
              <strong>{porcentaje.format(tasa)}</strong>
            </li>
          ))}
        </ul>
      )}
      {cohortes.length === 0 && <p>La tasa se calcula para ingresos regulares.</p>}
      {enCurso.length > 0 && <p className="cohortes-tasas-nota"><strong>En curso</strong> · {enCurso.length} {enCurso.length === 1 ? 'cohorte' : 'cohortes'}</p>}
      {porVerificar > 0 && <p className="cohortes-tasas-nota"><strong>Por verificar</strong> · {porVerificar} {porVerificar === 1 ? 'cohorte' : 'cohortes'}</p>}
    </figure>
  );
}

function DistribucionPlazos({ dentro, fuera, malla }) {
  const categorias = [
    { titulo: 'Dentro del plazo', valor: dentro, clase: 'dentro' },
    { titulo: 'Fuera del plazo', valor: fuera, clase: 'fuera' },
    { titulo: 'Dependen de la malla', valor: malla, clase: 'pendiente' },
  ];
  const total = dentro + fuera + malla;
  return (
    <figure className="cohortes-panel">
      <figcaption><h3>Plazo de graduación</h3><p>Graduaciones de ingresos regulares incluidos.</p></figcaption>
      {total > 0 ? <>
        <div className="cohortes-segmentos" aria-hidden="true">
          {categorias.filter(({ valor }) => valor > 0).map(({ valor, clase }) => (
            <span key={clase} className={`cohortes-color--${clase}`} style={{ flexGrow: valor }} />
          ))}
        </div>
        <ul className="cohortes-leyenda">
          {categorias.map(({ titulo, valor, clase }) => (
            <li key={clase}><span className={`cohortes-punto cohortes-color--${clase}`} aria-hidden="true" />
              {titulo}<strong>{numero.format(valor)}</strong></li>
          ))}
        </ul>
      </> : <p>Sin graduaciones de ingresos regulares en la selección.</p>}
    </figure>
  );
}

function MatriculaCohortes({ desercion, permanencia, activos, estadoPendiente }) {
  return (
    <section className="cohortes-panel">
      <h3>Matrícula de regulares</h3>
      <ul className="cohortes-leyenda cohortes-matricula">
        <li>Deserciones confirmadas<strong>{numero.format(desercion)}</strong></li>
        <li>Reingresos confirmados<strong>{numero.format(permanencia)}</strong></li>
        <li>Activos regulares<strong>{numero.format(activos)}</strong></li>
      </ul>
      {estadoPendiente > 0 && <p className="cohortes-matricula-pendiente"><strong>{numero.format(estadoPendiente)} por verificar</strong></p>}
    </section>
  );
}

export function ResumenCohortes({ filas, seleccionarIngreso }) {
  if (filas.length === 0) return null;
  const totales = {
    cohortes: 0, registros: 0, regulares: 0, graduaciones: 0, graduacionesRegulares: 0,
    elegibilidadPendiente: 0, dentro: 0, fuera: 0, malla: 0, activos: 0, desercion: 0, permanencia: 0, estadoPendiente: 0,
  };
  for (const fila of filas) {
    totales.cohortes += Number(Boolean(fila.periodoIngreso));
    totales.registros += fila.filas;
    totales.regulares += fila.ingresosRegulares;
    totales.graduaciones += fila.graduaciones;
    totales.graduacionesRegulares += fila.graduacionesRegulares;
    totales.elegibilidadPendiente += fila.elegibilidadPendiente;
    totales.dentro += fila.plazos.dentro;
    totales.fuera += fila.plazos.fuera;
    totales.malla += fila.plazos.depende_de_malla;
    totales.activos += fila.estados.en_curso;
    totales.desercion += fila.estados.desercion;
    totales.permanencia += fila.estados.permanencia;
    totales.estadoPendiente += fila.estados.por_verificar;
  }
  return (
    <section className="cohortes-dashboard" aria-label="Indicadores y gráficos de cohortes">
      <dl className="cohortes-indicadores">
        <Indicador titulo="Cohortes" valor={totales.cohortes} detalle={`${numero.format(totales.registros)} registros seleccionados`} Icono={Layers3} tono="azul" />
        <Indicador titulo="Ingresos regulares" valor={totales.regulares} detalle={`${numero.format(totales.elegibilidadPendiente)} con elegibilidad por verificar`} Icono={UsersRound} tono="azul" />
        <Indicador titulo="Graduaciones informadas" valor={totales.graduaciones} detalle={`${numero.format(totales.graduacionesRegulares)} de ingresos regulares`} Icono={GraduationCap} tono="verde" />
        <Indicador titulo="Dentro del plazo" valor={totales.dentro} detalle="Graduaciones de ingresos regulares" Icono={Timer} tono="verde" />
      </dl>
      <div className={`cohortes-graficos${filas.length === 1 && totales.regulares > 0 ? ' cohortes-graficos--una-cohorte' : ''}`}>
        <TasasPorCohorte filas={filas} seleccionarIngreso={seleccionarIngreso} />
        <div className="cohortes-graficos-secundarios">
          <DistribucionPlazos {...totales} />
          {totales.regulares > 0 && <MatriculaCohortes {...totales} />}
        </div>
      </div>
    </section>
  );
}
