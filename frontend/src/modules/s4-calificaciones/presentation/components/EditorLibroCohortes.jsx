import { useEffect, useState } from 'react';
import { usarAdvertenciaCambiosSinGuardar, usarConfirmacionCierre } from '../../domain/cambiosSinGuardar';
import { AlertaInstitucional } from './interfaz';
import { archivoDeCohortes, actualizarLibroCohortes, leerCuadriculaCohortes } from '../../infrastructure/repositories/importarCohortesExcel';

const FILAS_POR_PAGINA = 50;
const normalizarBusqueda = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

export function EditorLibroCohortes({ listado, editable, alCerrar, alGuardar }) {
  const [hojas, establecerHojas] = useState([]);
  const [indice, establecerIndice] = useState(0);
  const [pagina, establecerPagina] = useState(0);
  const [busqueda, establecerBusqueda] = useState('');
  const [cambios, establecerCambios] = useState(() => new Map());
  const [error, establecerError] = useState('');
  const [ocupado, establecerOcupado] = useState(false);
  const [guardado, establecerGuardado] = useState(false);
  usarAdvertenciaCambiosSinGuardar(cambios.size > 0);
  const cerrar = usarConfirmacionCierre(cambios.size > 0, alCerrar);
  useEffect(() => {
    let activo = true;
    Promise.resolve().then(() => leerCuadriculaCohortes(archivoDeCohortes(listado)))
      .then((datos) => { if (activo) establecerHojas(datos); })
      .catch((fallo) => { if (activo) establecerError(fallo.message); });
    return () => { activo = false; };
  }, [listado]);

  const hoja = hojas[indice];
  const consultar = normalizarBusqueda(busqueda);
  const filas = hoja?.filas ?? [];
  const coincidencias = consultar ? filas.filter(({ numero, celdas }) =>
    String(numero) === consultar || hoja.columnas.some((columna) =>
      normalizarBusqueda(celdas[columna] ?? '').includes(consultar))) : filas;
  const paginaVisible = Math.min(pagina, Math.max(0, Math.ceil(coincidencias.length / FILAS_POR_PAGINA) - 1));
  const inicio = paginaVisible * FILAS_POR_PAGINA;

  function actualizarCeldas(entradas) {
    establecerGuardado(false);
    establecerCambios((actual) => {
      const siguiente = new Map(actual);
      const filas = new Map(siguiente.get(hoja.ruta));
      for (const [numero, columna, valor] of entradas) {
        const celdas = new Map(filas.get(numero));
        celdas.set(columna, valor);
        filas.set(numero, celdas);
      }
      siguiente.set(hoja.ruta, filas);
      return siguiente;
    });
  }

  function pegarCeldas(evento, numero, columna) {
    const texto = evento.clipboardData.getData('text/plain');
    if (!/[\t\r\n]/.test(texto)) return;
    evento.preventDefault();
    const filaInicial = hoja.filas.findIndex((fila) => fila.numero === numero);
    const columnaInicial = hoja.columnas.indexOf(columna);
    const entradas = texto.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n').flatMap((fila, i) =>
      fila.split('\t').map((valor, j) => [hoja.filas[filaInicial + i]?.numero, hoja.columnas[columnaInicial + j], valor]));
    if (entradas.some(([fila, letra]) => !fila || !letra)) {
      establecerError('El rango pegado supera las filas o columnas de esta hoja.');
      return;
    }
    establecerError('');
    actualizarCeldas(entradas);
  }

  async function procesar(descarga) {
    establecerOcupado(true);
    establecerError('');
    try {
      const archivo = await actualizarLibroCohortes(archivoDeCohortes(listado), cambios);
      if (descarga) {
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = archivo.name;
        enlace.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        await alGuardar(archivo);
        establecerCambios(new Map());
        establecerGuardado(true);
      }
    } catch (fallo) {
      establecerError(fallo.message);
    } finally {
      establecerOcupado(false);
    }
  }

  return <section className="seguimiento-api-section cohortes-editor-libro" aria-label="Editor del Excel">
    <div className="cohortes-encabezado">
      <div><h2>Excel cargado</h2><p>{listado.nombre}</p></div>
      <div className="cohortes-editor-acciones">
        <button type="button" className="button button-outline" disabled={ocupado} onClick={() => void cerrar()}>Volver al reporte</button>
        <button type="button" className="button button-outline" disabled={ocupado} onClick={() => void procesar(true)}>Descargar Excel</button>
        {editable && <button type="button" className="button button-primary" disabled={ocupado || !cambios.size}
          onClick={() => void procesar(false)}>Guardar cambios</button>}
      </div>
    </div>
    {error && <AlertaInstitucional tono="danger" role="alert">{error}</AlertaInstitucional>}
    {guardado && <p role="status">Cambios guardados.</p>}
    {!hoja && !error && <p role="status">Abriendo el Excel…</p>}
    {hoja && <>
      <div className="cohortes-editor-acciones" role="group" aria-label="Hojas del Excel">
        {hojas.map((item, orden) => <button key={item.ruta} type="button"
          className={`button button-sm ${orden === indice ? 'button-primary' : 'button-outline'}`}
          aria-pressed={orden === indice} onClick={() => { establecerIndice(orden); establecerPagina(0); }}>
          {item.nombre}
        </button>)}
      </div>
      <div className="field cohortes-editor-buscador">
        <label htmlFor="cohortes-editor-buscar">Buscar en esta hoja</label>
        <input className="input" id="cohortes-editor-buscar" type="search" value={busqueda}
          placeholder="Nombre, cédula, texto o fila"
          onChange={(evento) => { establecerBusqueda(evento.target.value); establecerPagina(0); }} />
      </div>
      {coincidencias.length === 0 && <p role="status">No hay filas que coincidan con la búsqueda.</p>}
      <div className="cohortes-cuadricula" tabIndex={0} role="region" aria-label={`Hoja ${hoja.nombre}`}>
        <table>
          <thead><tr><th scope="col">Fila</th>{hoja.columnas.map((columna) => <th scope="col" key={columna}>{columna}</th>)}</tr></thead>
          <tbody>{coincidencias.slice(inicio, inicio + FILAS_POR_PAGINA).map(({ numero, celdas }) => <tr key={numero}>
            <th scope="row">{numero}</th>
            {hoja.columnas.map((columna) => {
              const valor = cambios.get(hoja.ruta)?.get(numero)?.get(columna) ?? celdas[columna] ?? '';
              return <td key={columna}>{editable ? <input aria-label={`${columna}${numero}`} value={valor} disabled={ocupado}
                onPaste={(evento) => pegarCeldas(evento, numero, columna)}
                onChange={(evento) => actualizarCeldas([[numero, columna, evento.target.value]])} /> : valor}</td>;
            })}
          </tr>)}</tbody>
        </table>
      </div>
      <div className="cohortes-editor-acciones">
        <button type="button" className="button button-outline" onClick={() => establecerPagina(paginaVisible - 1)} disabled={paginaVisible === 0}>Anterior</button>
        <span>{coincidencias.length ? inicio + 1 : 0}–{Math.min(inicio + FILAS_POR_PAGINA, coincidencias.length)} de {coincidencias.length} filas</span>
        <button type="button" className="button button-outline" onClick={() => establecerPagina(paginaVisible + 1)}
          disabled={inicio + FILAS_POR_PAGINA >= coincidencias.length}>Siguiente</button>
      </div>
    </>}
  </section>;
}
