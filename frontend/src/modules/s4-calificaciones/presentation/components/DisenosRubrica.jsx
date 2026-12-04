import { useEffect, useState } from 'react';
import { BotonPdf } from './BotonPdf';
import { DialogoGenares } from './dialogos';
import { getJsonApi, postJsonApi } from '../services/clienteHttp';
import { obtenerPdfDisenoRubrica } from '../services/documentosApi';

const RUTA = '/configuracion-general/disenos-rubrica';

export default function DisenosRubrica() {
  const [catalogo, setCatalogo] = useState(null);
  const [diseno, setDiseno] = useState(null);
  const [origen, setOrigen] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState('');

  function seleccionar({ version, ...valores }) {
    setOrigen(version);
    setDiseno(valores);
  }

  useEffect(() => {
    const controlador = new AbortController();
    getJsonApi(RUTA, { signal: controlador.signal }).then((respuesta) => {
      setCatalogo(respuesta);
      seleccionar(respuesta.disenos[0]);
    }).catch((fallo) => {
      if (!controlador.signal.aborted) setError(fallo.message);
    });
    return () => controlador.abort();
  }, []);

  function cambiar(campo, valor) {
    setDiseno((actual) => ({ ...actual, [campo]: valor }));
  }

  function cargarLogo(evento) {
    const archivo = evento.currentTarget.files?.[0];
    evento.currentTarget.value = '';
    if (!archivo) return;
    if (!['image/png', 'image/jpeg'].includes(archivo.type) || archivo.size > 48000) {
      setError('El logo debe ser PNG o JPG y pesar hasta 48 KB.');
      return;
    }
    setError('');
    setLeyendo(true);
    const lector = new FileReader();
    lector.onload = () => cambiar('logo', lector.result);
    lector.onerror = () => setError('No se pudo leer el logo.');
    lector.onloadend = () => setLeyendo(false);
    lector.readAsDataURL(archivo);
  }

  async function publicar(evento) {
    evento.preventDefault();
    if (guardando || leyendo) return;
    setGuardando(true);
    try {
      const confirmacion = await DialogoGenares.fire({
        title: '¿Publicar este diseño?',
        text: 'Las nuevas versiones de rúbrica usarán este diseño. Las versiones existentes conservan el suyo.',
        showCancelButton: true,
        focusCancel: true,
        confirmButtonText: 'Publicar diseño',
        cancelButtonText: 'Seguir editando',
      });
      if (!confirmacion.isConfirmed) return;
      const publicado = await postJsonApi(RUTA, diseno);
      setCatalogo((actual) => ({ ...actual, disenos: [publicado, ...actual.disenos] }));
      seleccionar(publicado);
      await DialogoGenares.fire({ icon: 'success', title: 'Diseño publicado' });
    } catch (fallo) {
      await DialogoGenares.fire({ icon: 'error', title: 'No se pudo publicar el diseño', text: fallo.message });
    } finally {
      setGuardando(false);
    }
  }

  return <form className="card config-textos-calificacion" onSubmit={publicar}>
    <h2>Diseño de rúbricas</h2>
    {catalogo && <p>Diseño para nuevas versiones: <strong>{catalogo.disenos[0].nombre}</strong>.</p>}
    {error && <p role="alert">{error}</p>}
    {diseno && <>
      {!catalogo.disponible && <p role="status">Aplica la migración 018 para publicar diseños.</p>}
      <fieldset disabled={guardando || leyendo}>
        <div className="config-diseno-campos">
          <label className="field">Diseño de origen
            <select className="select" value={origen} onChange={(e) => seleccionar(catalogo.disenos.find(({ version }) => version === Number(e.target.value)))}>
              {catalogo.disenos.map(({ version, nombre }) => <option key={version} value={version}>{version ? `V${version} · ${nombre}` : nombre}</option>)}
            </select>
          </label>
          <label className="field">Nombre del diseño
            <input className="input" required maxLength={80} value={diseno.nombre} onChange={(e) => cambiar('nombre', e.target.value)} />
          </label>
          <label className="field">Tipografía
            <select className="select" value={diseno.tipografia} onChange={(e) => cambiar('tipografia', e.target.value)}>
              <option value="Carlito">Carlito (oficial)</option><option value="Helvetica">Helvetica</option><option value="Times">Times</option>
            </select>
          </label>
          <label className="field">Color del texto
            <input type="color" value={diseno.colorTexto} onChange={(e) => cambiar('colorTexto', e.target.value)} />
          </label>
          <label className="field">Color de los bordes
            <input type="color" value={diseno.colorBordes} onChange={(e) => cambiar('colorBordes', e.target.value)} />
          </label>
          <label className="field">Desplazamiento del encabezado (pt)
            <input className="input" type="number" min={-10} max={24} step={1} required value={diseno.desplazamientoEncabezado}
              onChange={(e) => cambiar('desplazamientoEncabezado', e.target.value === '' ? '' : Number(e.target.value))} />
            <small>Usa un valor negativo para subirlo o uno positivo para bajarlo.</small>
          </label>
          <label className="field">Ancho de las tablas (% del formato oficial)
            <input className="input" type="number" min={90} max={112} step={1} required value={diseno.anchoTabla}
              onChange={(e) => cambiar('anchoTabla', e.target.value === '' ? '' : Number(e.target.value))} />
          </label>
          <div className="field">
            <label htmlFor="diseno-rubrica-logo">Logo del encabezado</label>
            <input id="diseno-rubrica-logo" type="file" accept="image/png,image/jpeg" onChange={cargarLogo} />
            {diseno.logo ? <div className="config-diseno-logo">
              <img src={diseno.logo} alt="Logo seleccionado" />
              <button className="button button-outline button-sm" type="button" onClick={() => cambiar('logo', null)}>Usar logo oficial</button>
            </div> : <small>Se usa el logo oficial. PNG o JPG de hasta 48 KB.</small>}
          </div>
        </div>
        <label className="config-opcion"><input type="checkbox" checked={diseno.repetirColumnas} onChange={(e) => cambiar('repetirColumnas', e.target.checked)} /> Repetir los títulos de columnas al continuar una tabla en otra página</label>
        <div className="config-diseno-acciones">
          <BotonPdf obtenerPdf={() => obtenerPdfDisenoRubrica(diseno)}>Vista previa PDF</BotonPdf>
          <button type="submit" className="button button-primary" disabled={!catalogo.disponible}>Publicar diseño</button>
        </div>
      </fieldset>
    </>}
  </form>;
}
