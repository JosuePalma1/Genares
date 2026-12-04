import DisenosRubrica from '../components/DisenosRubrica';
import './configuracionGeneral.css';
import TextosCalificacion from '../components/TextosCalificacion';
import VistaPreviaFlujo from '../components/VistaPreviaFlujo';
import PoliticaConvocatorias from '../components/PoliticaConvocatorias';
import NumeracionActas from '../components/NumeracionActas';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getJsonApi, postJsonApi, putJsonApi } from '../services/clienteHttp';
import { EncabezadoPagina } from '../components/interfaz';
import { DialogoGenares } from '../components/dialogos';
import { HORARIO_PROGRAMACION_PREDETERMINADO } from '../../domain/horarioProgramacion';

const legible = (v) => v.replaceAll('_', ' ').toLowerCase();
function Seleccion({ opciones, valor, cambiar, titulo }) {
  return (
    <details>
      <summary>
        {titulo} ({valor.length})
      </summary>
      {[...new Set([...opciones, ...valor])].map((o) => (
        <label key={o} className="config-opcion">
          <input
            type="checkbox"
            checked={valor.includes(o)}
            onChange={(e) => cambiar(e.target.checked ? [...valor, o] : valor.filter((x) => x !== o))}
          />{' '}
          {legible(o)}
        </label>
      ))}
    </details>
  );
}
function PermisosRoles() {
  const [matriz, setMatriz] = useState(null);
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    getJsonApi('/configuracion-general/roles')
      .then(setMatriz)
      .catch((e) => setAviso(e.message));
  }, []);
  async function guardar(rol) {
    setOcupado(true);
    try {
      const { revision } = await postJsonApi('/configuracion-general/roles', rol);
      setMatriz((m) => ({ ...m, roles: m.roles.map((r) => (r.rol === rol.rol ? { ...r, revision } : r)) }));
      setAviso('Permisos guardados. Se aplican desde la siguiente operación.');
    } catch (e) {
      setAviso(e.message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <section className="card">
      <h2>Permisos por rol</h2>
      {aviso && <p role="status">{aviso}</p>}
      {matriz?.roles.map((r) => (
        <details key={r.rol}>
          <summary>{legible(r.rol)}</summary>
          <fieldset disabled={ocupado}>
            <Seleccion
              titulo="Operaciones permitidas"
              opciones={matriz.catalogo}
              valor={r.permisos}
              cambiar={(permisos) =>
                setMatriz((m) => ({
                  ...m,
                  roles: m.roles.map((item) => (item.rol === r.rol ? { ...item, permisos } : item)),
                }))
              }
            />
            <button type="button" onClick={() => guardar(r)}>
              Guardar permisos de {legible(r.rol)}
            </button>
          </fieldset>
        </details>
      ))}
    </section>
  );
}

function Umbral() {
  const [valor, setValor] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    getJsonApi('/documentos/configuracion/umbral-general')
      .then((c) => setValor(c.notaMinima))
      .catch((e) => setAviso(e.message));
  }, []);
  async function guardar(e) {
    e.preventDefault();
    setOcupado(true);
    try {
      const c = await putJsonApi('/documentos/configuracion/umbral-general', { notaMinima: valor });
      setValor(c.notaMinima);
      setAviso('Umbral guardado para nuevos procesos.');
    } catch (err) {
      setAviso(err.message);
    } finally {
      setOcupado(false);
    }
  }
  return (
    <form className="card" onSubmit={guardar}>
      <h2>Aprobación</h2>
      <label>
        Porcentaje mínimo de la escala final{' '}
        <input
          required
          type="number"
          min="0"
          max="100"
          step=".01"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
        />
      </label>
      <button disabled={ocupado || valor === ''}>Guardar umbral</button>
      {aviso && <p role="status">{aviso}</p>}
    </form>
  );
}

export default function ConfiguracionGeneral() {
  const [config, setConfig] = useState(null);
  const [pasos, setPasos] = useState([]);
  const [ambito, setAmbito] = useState({});
  const [base, setBase] = useState(1);
  const [limiteEditado, setLimiteEditado] = useState(undefined);
  const puedeFijarCupo = config?.admiteHorarioProgramacion && !ambito.modalidad && !ambito.periodo;
  const limiteVigente = (carrera) => config?.versiones.find((v) =>
    (v.carrera ?? null) === (carrera ?? null) && !v.modalidad && !v.periodo
    && v.horarioProgramacion && Object.hasOwn(v.horarioProgramacion, 'limiteSimultaneas')
  )?.horarioProgramacion.limiteSimultaneas;
  const limiteGeneral = limiteVigente(null) ?? 2;
  const valorCupo = limiteEditado ?? (ambito.carrera ? limiteVigente(ambito.carrera) ?? '' : limiteGeneral);
  function usarVersion(v) {
    const horario = v.horarioProgramacion ?? HORARIO_PROGRAMACION_PREDETERMINADO;
    const { bloquearFechasPasadas, horaMinima, horaMaxima } = horario;
    setLimiteEditado(undefined);
    setPasos(v.pasos);
    setBase(v.version);
    setAmbito({
      carrera: v.carrera,
      modalidad: v.modalidad,
      periodo: v.periodo,
      redondeo: v.redondeo,
      umbral: v.umbral,
      diasCorreccion: v.diasCorreccion ?? null,
      oralSinSesion: v.oralSinSesion ?? false,
      evidenciaCorreccion: v.evidenciaCorreccion ?? true,
      horarioProgramacion: { bloquearFechasPasadas, horaMinima, horaMaxima },
    });
  }
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  async function cargar() {
    const c = await getJsonApi('/configuracion-general');
    setConfig(c);
    usarVersion(c);
  }
  useEffect(() => {
    cargar().catch((e) => setAviso(e.message));
  }, []);
  const editar = (i, campos) =>
    setPasos((actual) => actual.map((p, n) => (n === i ? { ...p, ...campos } : p)));
  const mover = (i, d) =>
    setPasos((actual) => {
      const copia = [...actual];
      [copia[i], copia[i + d]] = [copia[i + d], copia[i]];
      return copia;
    });
  async function publicar(e) {
    e.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setAviso('');
    try {
      const { horarioProgramacion, ...reglas } = ambito;
      const nuevosLimites = puedeFijarCupo && limiteEditado !== undefined
        ? { limiteSimultaneas: limiteEditado === '' ? null : Number(limiteEditado) }
        : {};
      if (config.admiteHorarioProgramacion && horarioProgramacion.horaMinima > horarioProgramacion.horaMaxima) {
        throw new Error('La hora mínima no puede ser posterior a la hora máxima.');
      }
      const nombre = (opciones, id, general) => opciones.find((opcion) => opcion.id === id)?.nombre ?? general;
      const alcance = [
        nombre(config.carreras, ambito.carrera, 'Todas las carreras'),
        nombre(config.modalidades, ambito.modalidad, 'Todas las modalidades'),
        nombre(config.periodos, ambito.periodo, 'Todos los períodos'),
      ].join(' · ');
      const confirmacion = await DialogoGenares.fire({
        icon: 'question',
        title: '¿Guardar reglas?',
        text: `La opción de calificar oral sin sesión se aplicará a los trabajos nuevos y existentes.${
          config.admiteHorarioProgramacion ? ' El horario se aplicará al programar y reprogramar.' : ''
        } ${alcance}. Las demás reglas del flujo se aplicarán a evaluaciones nuevas.`,
        showCancelButton: true,
        confirmButtonText: 'Guardar reglas',
        cancelButtonText: 'Seguir editando',
        focusCancel: true,
      });
      if (!confirmacion.isConfirmed) return;
      const { version } = await postJsonApi('/configuracion-general', {
        version: config.version,
        pasos,
        ...reglas,
        ...(config.admiteHorarioProgramacion
          ? { horarioProgramacion: { ...horarioProgramacion, ...nuevosLimites } }
          : {}),
      });
      setConfig((anterior) => ({ ...anterior, version }));
      await cargar().catch(() => {
        setAviso('Las reglas se guardaron. Recarga la página para actualizar la lista de versiones.');
      });
      await DialogoGenares.fire({
        icon: 'success',
        title: 'Reglas guardadas',
        text: `Se guardaron las reglas para este ámbito. ${alcance}. Las reglas más específicas tienen prioridad.`,
        confirmButtonText: 'Entendido',
      });
    } catch (err) {
      setAviso(err.message);
      await DialogoGenares.fire({ icon: 'error', title: 'No se pudieron guardar las reglas', text: err.message });
    } finally {
      setOcupado(false);
    }
  }
  function editarHorario(campos) {
    setAmbito((actual) => ({
      ...actual,
      horarioProgramacion: { ...actual.horarioProgramacion, ...campos },
    }));
  }
  const pasosPosterioresAlCierre = new Set(['FINALIZADO']);
  for (const paso of pasos) {
    if (paso.condiciones.some((condicion) => pasosPosterioresAlCierre.has(condicion))) {
      pasosPosterioresAlCierre.add('paso:' + paso.id);
    }
  }
  return (
    <div className="configuracion-general">
      <EncabezadoPagina
        title="Configuración general"
        description="Define el flujo que recibirán los nuevos procesos de evaluación."
      />
      {aviso && <p role="status">{aviso}</p>}
      {config?.carrerasActas && <NumeracionActas carreras={config.carrerasActas} periodos={config.periodos} />}
      {config?.puedePublicar && <TextosCalificacion />}
      {config?.puedePublicar && <DisenosRubrica />}
      {config?.puedePublicar && <Umbral />}
      {config?.puedePublicar && <PoliticaConvocatorias />}
      {config && <section className="card" aria-labelledby="config-presentacion-rubricas">
        <h2 id="config-presentacion-rubricas">Presentación de las evaluaciones</h2>
        <p>Los textos se editan en cada versión de rúbrica. Los trabajos conservan la versión que tienen asignada.</p>
        <p>Por ejemplo, una etapa puede mostrar <strong>Revisión proyecto escrito</strong> en el banner y <strong>Parte I</strong> debajo del encabezado institucional. En la oral puedes usar <strong>Sustentación del proyecto</strong> y <strong>Parte II</strong>.</p>
        <Link className="button button-outline" to="/rubricas">Abrir rúbricas</Link>
      </section>}
      {config?.puedeCambiarRoles && <PermisosRoles />}
      {config && (
        <form className="card" onSubmit={publicar}>
          <fieldset disabled={ocupado || !config.puedePublicar}>
            <legend>Flujo académico · versión {config.version}</legend>
            <label>
              Tomar como base{' '}
              <select
                value={base}
                onChange={(e) =>
                  usarVersion(config.versiones.find((v) => v.version === Number(e.target.value)))
                }
              >
                {config.versiones.map((v) => (
                  <option value={v.version} key={v.version}>
                    Versión {v.version}
                  </option>
                ))}
              </select>
            </label>
            <p>
              En los procesos nuevos se aplica la versión con más coincidencias específicas. En caso de empate
              se usa la más reciente.
            </p>
            <div className="config-ambito">
            {Object.entries({
              carrera: config.carreras,
              modalidad: config.modalidades,
              periodo: config.periodos,
            }).map(([campo, opciones]) => (
              <label key={campo}>
                {campo}{' '}
                <select
                  value={ambito[campo] ?? ''}
                  onChange={(e) => {
                    setLimiteEditado(undefined);
                    setAmbito({ ...ambito, [campo]: e.target.value || null });
                  }}
                >
                  <option value="">{campo === 'carrera' ? 'Todas las carreras' : 'Cualquiera'}</option>
                  {opciones.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.nombre}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <label>
              Redondeo de la nota publicada{' '}
              <select
                value={ambito.redondeo ?? 'HALF_UP'}
                onChange={(e) => setAmbito({ ...ambito, redondeo: e.target.value })}
              >
                <option value="HALF_UP">Redondear al segundo decimal (6,995 → 7,00)</option>
                <option value="TRUNCAR">Truncar al segundo decimal (6,995 → 6,99)</option>
              </select>
            </label>
            <label>
              Umbral específico (%){' '}
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                placeholder="Usar el umbral general"
                value={ambito.umbral ?? ''}
                onChange={(e) => setAmbito({ ...ambito, umbral: e.target.value || null })}
              />
            </label>
            </div>
            <label><input type="checkbox" checked={ambito.oralSinSesion ?? false}
              onChange={(e) => setAmbito({ ...ambito, oralSinSesion: e.target.checked })} /> Permitir calificar oral sin sustentación programada</label>
            <fieldset disabled={!config.admiteHorarioProgramacion}>
              <legend>Horario de programación de sustentaciones</legend>
              <label>
                <input type="checkbox" checked={ambito.horarioProgramacion.bloquearFechasPasadas}
                  onChange={(e) => editarHorario({ bloquearFechasPasadas: e.target.checked })} />
                Bloquear fechas pasadas
              </label>
              <label>
                Hora de inicio mínima
                <input type="time" required value={ambito.horarioProgramacion.horaMinima}
                  onChange={(e) => editarHorario({ horaMinima: e.target.value })} />
              </label>
              <label>
                Hora de inicio máxima
                <input type="time" required value={ambito.horarioProgramacion.horaMaxima}
                  onChange={(e) => editarHorario({ horaMaxima: e.target.value })} />
              </label>
              <p>{config.admiteHorarioProgramacion
                ? 'Se usa la fecha de Ecuador continental y el ámbito seleccionado arriba.'
                : 'Para editar estos límites, aplica el script s4-horario-programacion.sql.'}</p>
              {puedeFijarCupo ? (
                <label>
                  Máximo de sustentaciones simultáneas
                  <input type="number" min="1" max="2147483647" step="1" required={!ambito.carrera}
                    value={valorCupo} placeholder={`Usar el cupo de todas (${limiteGeneral})`}
                    onChange={(e) => setLimiteEditado(e.target.value)} />
                  <small>{ambito.carrera
                    ? 'Un valor le da un cupo independiente a esta carrera. Déjelo vacío para compartir el cupo de todas.'
                    : 'Este cupo lo comparten las carreras que no tienen un máximo propio.'}</small>
                </label>
              ) : config.admiteHorarioProgramacion && (
                <p>Para editar el máximo simultáneo, seleccione cualquier modalidad y cualquier período.</p>
              )}
            </fieldset>
            <fieldset>
              <legend>Solicitudes de corrección</legend>
              <label><input type="checkbox" checked={ambito.evidenciaCorreccion ?? true} onChange={e => setAmbito({...ambito,evidenciaCorreccion:e.target.checked})}/> Requerir evidencia adjunta</label>
              <label>Plazo desde el cierre (días)<input type="number" min="0" max="36500" step="1" value={ambito.diasCorreccion ?? ''} placeholder="Sin límite" onChange={e=>setAmbito({...ambito,diasCorreccion:e.target.value === '' ? null : Number(e.target.value)})}/></label>
            </fieldset>
            {pasos.map((p, i) => (
              <details className="config-paso" key={p.id}>
                <summary>
                  {i + 1}. {p.nombre}
                </summary>
                <label>
                  Nombre{' '}
                  <input
                    required
                    maxLength={100}
                    value={p.nombre}
                    onChange={(e) => editar(i, { nombre: e.target.value })}
                  />
                </label>
                <label>
                  Tipo{' '}
                  <select
                    value={p.tipo}
                    onChange={(e) =>
                      editar(i, {
                        tipo: e.target.value,
                        ejecutores: e.target.value === 'MANUAL' ? ['COORDINACION'] : [],
                        aprobadores: [],
                      })
                    }
                  >
                    <option value="AUTOMATICO">Automático</option>
                    <option value="MANUAL">Manual</option>
                  </select>
                </label>
                <Seleccion
                  titulo="Condiciones que deben cumplirse"
                  opciones={[...config.condiciones, ...pasos.slice(0, i).map((x) => 'paso:' + x.id)]}
                  valor={p.condiciones}
                  cambiar={(condiciones) => editar(i, { condiciones })}
                />
                {p.tipo === 'MANUAL' && (
                  <>
                    <Seleccion
                      titulo="Roles que registran el paso"
                      opciones={config.roles}
                      valor={p.ejecutores}
                      cambiar={(ejecutores) => editar(i, { ejecutores })}
                    />
                    <Seleccion
                      titulo="Roles que pueden dar aprobación previa (opcional)"
                      opciones={config.roles}
                      valor={p.aprobadores}
                      cambiar={(aprobadores) => editar(i, { aprobadores })}
                    />
                  </>
                )}
                <Seleccion
                  titulo="Exigir antes de estas acciones"
                  opciones={['PROGRAMAR', 'CERRAR_ESCRITA', 'CERRAR_ORAL']}
                  valor={p.exigirPara ?? []}
                  cambiar={(exigirPara) => editar(i, { exigirPara })}
                />
                {p.exigirPara?.includes('PROGRAMAR') && (
                  <fieldset>
                    <legend>Si se intenta programar con este paso pendiente</legend>
                    <label>Respuesta del sistema
                      <select value={p.modoProgramacion ?? 'BLOQUEAR'} onChange={e=>editar(i,{modoProgramacion:e.target.value})}>
                        <option value="BLOQUEAR">Bloquear</option><option value="ADVERTIR">Advertir y pedir confirmación</option><option value="PERMITIR">Permitir</option>
                      </select>
                    </label>
                    {(p.modoProgramacion ?? 'BLOQUEAR') === 'BLOQUEAR' && <>
                      <Seleccion titulo="Roles que pueden registrar una excepción justificada" opciones={config.roles} valor={p.rolesExcepcion ?? []} cambiar={rolesExcepcion=>editar(i,{rolesExcepcion,pasoAprobacionExcepcion:rolesExcepcion.length ? p.pasoAprobacionExcepcion : undefined})} />
                      {!!p.rolesExcepcion?.length && <label>Aprobación previa para la excepción
                        <select value={p.pasoAprobacionExcepcion ?? ''} onChange={e=>editar(i,{pasoAprobacionExcepcion:e.target.value || undefined})}>
                          <option value="">Sin aprobación previa</option>
                          {pasos.slice(0,i).filter(s=>s.tipo==='MANUAL' && s.aprobadores.length).map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
                        </select>
                        <small>Puedes elegir un paso manual anterior que tenga aprobadores.</small>
                      </label>}
                    </>}
                  </fieldset>
                )}
                <label>
                  <input
                    type="checkbox"
                    checked={p.obligatorio}
                    disabled={!p.obligatorio && pasosPosterioresAlCierre.has('paso:' + p.id)}
                    onChange={(e) => editar(i, { obligatorio: e.target.checked })}
                  />{' '}
                  Exigir para finalizar el trabajo
                </label>
                {pasosPosterioresAlCierre.has('paso:' + p.id) && (
                  <p>Este paso se cumple después de finalizar el trabajo. {p.obligatorio && 'Desmarca el requisito para guardar.'}</p>
                )}
                <div className="config-acciones">
                  <button type="button" disabled={!i} onClick={() => mover(i, -1)}>
                    Subir
                  </button>{' '}
                  <button type="button" disabled={i === pasos.length - 1} onClick={() => mover(i, 1)}>
                    Bajar
                  </button>
                  <button type="button" onClick={() => setPasos(pasos.filter((x) => x.id !== p.id))}>
                    Quitar de la nueva versión
                  </button>
                </div>
              </details>
            ))}
            <VistaPreviaFlujo config={config} pasos={pasos} ambito={ambito} />
            <div className="config-acciones">
            <button
              type="button"
              onClick={() =>
                setPasos([
                  ...pasos,
                  {
                    id: 'h_' + crypto.randomUUID(),
                    nombre: 'Nuevo paso',
                    tipo: 'MANUAL',
                    ejecutores: ['COORDINACION'],
                    aprobadores: [],
                    condiciones: [],
                    obligatorio: false,
                  },
                ])
              }
            >
              Añadir paso
            </button>
            <button type="submit" className="button button-primary">
              Guardar reglas
            </button>
            </div>
          </fieldset>
        </form>
      )}
    </div>
  );
}
