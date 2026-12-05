const MAXIMO_ARCHIVO = 10 * 1024 * 1024;
const MAXIMO_XML_TOTAL = 20 * 1024 * 1024;
const RELACION_HOJA = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet';
const NS_LIBRO = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const NS_RELACIONES_LIBRO = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const NS_RELACIONES_PAQUETE = 'http://schemas.openxmlformats.org/package/2006/relationships';

const encabezados = {
  cedula: ['identificacion', 'cedula'],
  ingreso: ['periodo de ingreso', 'periodo ingreso'],
  tipo: ['tipo de alumno', 'tipo alumno', 'tipo de ingreso'],
  graduacion: ['periodo de graduacion/graduado', 'periodo de graduacion'],
  observacion: ['observacion', 'observaciones'],
};

const normalizar = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '')
  .trim().toLowerCase().replace(/\s+/g, ' ');
const elementos = (nodo, ns, nombre) => Array.from(nodo.getElementsByTagNameNS(ns, nombre));
const textoExcel = (nodo) => elementos(nodo, NS_LIBRO, 't').map((parte) => parte.textContent).join('');

function leerXml(bytes, nombre, ns, raiz) {
  if (!bytes[nombre]) throw new Error('El Excel está incompleto.');
  const fuente = new TextDecoder().decode(bytes[nombre]);
  if (/<!DOCTYPE/i.test(fuente)) throw new Error('El Excel tiene una estructura XML no compatible.');
  const { documentElement } = new DOMParser().parseFromString(fuente, 'application/xml');
  if (documentElement?.localName !== raiz || documentElement.namespaceURI !== ns) {
    throw new Error('El Excel tiene una estructura XML no compatible.');
  }
  return documentElement;
}

function celdasDeFila(fila, cadenas, recortar = true) {
  const celdas = new Map();
  for (const celda of elementos(fila, NS_LIBRO, 'c')) {
    const columna = /^([A-Z]+)\d+$/.exec(celda.getAttribute('r'))?.[1];
    if (!columna) continue;
    const tipo = celda.getAttribute('t') || 'n';
    const valor = elementos(celda, NS_LIBRO, 'v')[0]?.textContent ?? '';
    const texto = tipo === 'inlineStr' ? textoExcel(celda)
      : tipo === 's' ? cadenas[valor] : valor;
    celdas.set(columna, { texto: (recortar ? texto?.trim() : texto) ?? '', tipo, estilo: Number(celda.getAttribute('s') || 0) });
  }
  return celdas;
}

function identificarColumnas(celdas) {
  const columnas = {};
  for (const [campo, nombres] of Object.entries(encabezados)) {
    const coincidencias = [...celdas].filter(([, celda]) => nombres.includes(normalizar(celda.texto)));
    if (coincidencias.length !== 1) return null;
    columnas[campo] = coincidencias[0][0];
  }
  return columnas;
}

function normalizarCedula(valor) {
  // Excel puede omitir el cero inicial incluso si el listado se exporta luego como texto.
  return /^\d{9,10}$/.test(valor) ? valor.padStart(10, '0') : null;
}

function contextoFechas(libro, partes) {
  const origen1904 = ['1', 'true'].includes(elementos(libro, NS_LIBRO, 'workbookPr')[0]?.getAttribute('date1904'));
  const epoca = origen1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
  if (!partes['xl/styles.xml']) return { epoca, estilosFecha: new Set() };
  const estilos = leerXml(partes, 'xl/styles.xml', NS_LIBRO, 'styleSheet');
  const formatosFecha = new Set(elementos(estilos, NS_LIBRO, 'numFmt').filter((formato) =>
    /[yd]/i.test(formato.getAttribute('formatCode').replace(/"[^"]*"|\\.|\[[^\]]*\]/g, '')),
  ).map((formato) => Number(formato.getAttribute('numFmtId'))));
  const estilosFecha = new Set();
  const xfs = elementos(estilos, NS_LIBRO, 'cellXfs')[0];
  if (xfs) elementos(xfs, NS_LIBRO, 'xf').forEach((xf, indice) => {
    const formato = Number(xf.getAttribute('numFmtId'));
    if ((formato >= 14 && formato <= 17) || formato === 22
      || (formato >= 27 && formato <= 36) || (formato >= 50 && formato <= 58)
      || formatosFecha.has(formato)) estilosFecha.add(indice);
  });
  return { epoca, estilosFecha };
}

function normalizarPeriodo(celda, fechas) {
  const valor = celda?.texto ?? '';
  if (celda?.tipo === 'n' && fechas.estilosFecha.has(celda.estilo) && /^\d+(?:\.\d+)?$/.test(valor)) {
    const fecha = new Date(fechas.epoca + Math.floor(Number(valor)) * 86400000);
    return periodoDeFecha(fecha.getUTCFullYear(), fecha.getUTCMonth() + 1);
  }
  const periodo = /^(20\d{2})(?:\s*[-/]\s*)?([12])$/.exec(valor);
  if (periodo) return `${periodo[1]}-${periodo[2]}`;
  const fecha = /^(20\d{2})-(\d{2})-(\d{2})(?:T.*)?$/.exec(valor);
  if (!fecha) return null;
  const [, anio, mes, dia] = fecha.map(Number);
  if (new Date(Date.UTC(anio, mes - 1, dia)).getUTCDate() !== dia) return null;
  return periodoDeFecha(anio, mes);
}

function periodoDeFecha(anio, mes) {
  return anio >= 2000 && anio <= 2099 && mes >= 1 && mes <= 12 ? `${anio}-${mes <= 6 ? 1 : 2}` : null;
}

function normalizarTipoIngreso(valor) {
  const tipo = normalizar(valor);
  if (!tipo || /^(?:ingreso )?regular$|^(?:ingreso (?:por )?)?(?:cupos? (?:de )?)?(?:normal|nivelacion)$/.test(tipo)) return 'regular';
  if (/^hom(?:o)?log(?:ante|ad[oa]|acion)(?: extern[oa])?$/.test(tipo)) return 'homologacion_externa';
  if (/^homolog(?:ante|ad[oa]|acion) intern[oa]$/.test(tipo)) return 'homologacion_interna';
  if (/\bcambio (?:de )?carrera\b/.test(tipo)) return 'cambio_carrera';
  return null;
}

function leerPensum(valor) {
  const pensum = normalizar(valor);
  if (/^(?:malla |pensum )?(?:8(?:\s*(?:niveles|semestres))?|actual|vigente|redisenad[oa]|rediseno)$/.test(pensum)) return 8;
  if (/^(?:malla |pensum )?(?:9(?:\s*(?:niveles|semestres))?|anterior|antigu[oa])$/.test(pensum)) return 9;
  return null;
}

function normalizarMatricula(valor) {
  const texto = normalizar(valor);
  if (['si', 'true', '1', 'x', 'matriculado', 'matriculada', 'activo', 'activa'].includes(texto)) return true;
  if (['no', 'false', '0', 'no matriculado', 'no matriculada', 'sin matricula'].includes(texto)) return false;
  return null;
}

function identificarCamposOpcionales(celdas) {
  let pensum;
  const nombres = {};
  const campos = {
    apellido_1: ['primer apellido', 'apellido 1', 'apellido_1'],
    apellido_2: ['segundo apellido', 'apellido 2', 'apellido_2'],
    nombre_1: ['primer nombre', 'nombre 1', 'nombre_1'],
    nombre_2: ['segundo nombre', 'nombre 2', 'nombre_2'],
    apellidos: ['apellidos'],
    nombres: ['nombres'],
    nombreCompleto: ['apellidos y nombres', 'nombres y apellidos', 'nombre completo', 'estudiante'],
  };
  const matriculas = new Map();
  for (const [columna, celda] of celdas) {
    const titulo = normalizar(celda.texto);
    const campo = Object.keys(campos).find((clave) => campos[clave].includes(titulo));
    if (campo) nombres[campo] = columna;
    if (['pensum', 'malla', 'pensum / malla', 'malla curricular'].includes(titulo)) pensum = columna;
    const periodo = /^(?:matricul(?:a|ado|ada)(?: vigente| actual)?\s*[:–-]?\s*)?\(?(20\d{2}-[12])\)?$/.exec(titulo)?.[1];
    if (periodo) matriculas.set(periodo, columna);
  }
  return { pensum, matriculas, nombres };
}

function normalizarFila(fila, celdas, columnas, opcionales, fechas) {
  const original = Object.fromEntries(Object.entries(columnas)
    .map(([campo, columna]) => [campo, celdas.get(columna)?.texto ?? '']));
  if (!Object.values(original).some(Boolean)) return null;

  const cedula = normalizarCedula(original.cedula);
  if (!cedula) return null;
  const periodoIngreso = normalizarPeriodo(celdas.get(columnas.ingreso), fechas);
  const tipoIngreso = normalizarTipoIngreso(original.tipo);
  const periodoGraduacion = normalizarPeriodo(celdas.get(columnas.graduacion), fechas);
  const ultimoPeriodoObservado = normalizarPeriodo(celdas.get(columnas.observacion), fechas);
  const pensum = celdas.get(opcionales.pensum)?.texto;
  const semestresBase = pensum ? leerPensum(pensum) : null;
  const matriculasAlCorte = Object.fromEntries([...opcionales.matriculas].flatMap(([periodo, columna]) => {
    const estado = normalizarMatricula(celdas.get(columna)?.texto ?? '');
    return estado === null ? [] : [[periodo, estado]];
  }));
  const incidencias = [];
  if (pensum && !semestresBase) incidencias.push('pensum_no_reconocido');
  if (!periodoIngreso) incidencias.push('periodo_ingreso_invalido');
  if (!tipoIngreso) incidencias.push('tipo_ingreso_sin_clasificar');
  if (original.graduacion && !periodoGraduacion) incidencias.push('periodo_graduacion_invalido');
  if (original.observacion && !ultimoPeriodoObservado) incidencias.push('observacion_invalida');
  if (periodoIngreso && periodoGraduacion && periodoGraduacion < periodoIngreso) incidencias.push('graduacion_anterior_al_ingreso');
  if (periodoIngreso && ultimoPeriodoObservado && ultimoPeriodoObservado < periodoIngreso) incidencias.push('observacion_anterior_al_ingreso');
  if (original.graduacion && original.observacion) incidencias.push('graduacion_y_observacion');
  const nombres = Object.fromEntries(Object.entries(opcionales.nombres).flatMap(([campo, columna]) => {
    const valor = celdas.get(columna)?.texto;
    return valor ? [[campo, valor]] : [];
  }));
  if (!nombres.nombreCompleto) {
    const nombreCompleto = ([nombres.apellidos, nombres.nombres].some(Boolean)
      ? [nombres.apellidos, nombres.nombres]
      : ['apellido_1', 'apellido_2', 'nombre_1', 'nombre_2'].map((campo) => nombres[campo])).filter(Boolean).join(' ');
    if (nombreCompleto) nombres.nombreCompleto = nombreCompleto;
  }
  return {
    ...nombres,
    fila, cedula, periodoIngreso, tipoIngreso, periodoGraduacion, ultimoPeriodoObservado, original, incidencias,
    ...(semestresBase ? { semestresBase } : {}),
    ...(Object.keys(matriculasAlCorte).length ? { matriculasAlCorte } : {}),
  };
}

async function abrirExcel(archivo) {
  const { unzipSync } = await import('fflate');
  let tamanoXml = 0;
  try {
    return unzipSync(new Uint8Array(await archivo.arrayBuffer()), {
      filter: ({ name, originalSize }) => {
        if (!/^xl\/(?:workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(name)) return false;
        tamanoXml += originalSize;
        if (tamanoXml > MAXIMO_XML_TOTAL) throw new Error('El contenido XML excede el límite.');
        return true;
      },
    });
  } catch {
    throw new Error('No se pudo abrir el Excel. Comprueba que sea un archivo .xlsx válido de hasta 10 MB.');
  }
}

async function leerLibroMatricula(archivo) {
  if (!/\.xlsx$/i.test(archivo?.name ?? '')) throw new Error('Selecciona un listado de matrícula en formato .xlsx.');
  if (archivo.size > MAXIMO_ARCHIVO) throw new Error('El Excel debe pesar como máximo 10 MB.');
  const partes = await abrirExcel(archivo);
  const libro = leerXml(partes, 'xl/workbook.xml', NS_LIBRO, 'workbook');
  const relaciones = leerXml(partes, 'xl/_rels/workbook.xml.rels', NS_RELACIONES_PAQUETE, 'Relationships');
  const rutas = new Map(elementos(relaciones, NS_RELACIONES_PAQUETE, 'Relationship')
    .filter((relacion) => relacion.getAttribute('Type') === RELACION_HOJA && relacion.getAttribute('TargetMode') !== 'External')
    .map((relacion) => [
      relacion.getAttribute('Id'),
      relacion.getAttribute('Target').replace(/^\/?(?:xl\/)?/, 'xl/'),
    ]));
  const cadenas = partes['xl/sharedStrings.xml']
    ? elementos(leerXml(partes, 'xl/sharedStrings.xml', NS_LIBRO, 'sst'), NS_LIBRO, 'si').map(textoExcel)
    : [];

  const fechas = contextoFechas(libro, partes);
  const hojas = [];
  for (const hoja of elementos(libro, NS_LIBRO, 'sheet')) {
    const ruta = rutas.get(hoja.getAttributeNS(NS_RELACIONES_LIBRO, 'id'));
    if (!ruta || !partes[ruta]) continue;
    const datos = leerXml(partes, ruta, NS_LIBRO, 'worksheet');
    hojas.push({ ruta, nombre: hoja.getAttribute('name'), filas: elementos(datos, NS_LIBRO, 'row') });
  }
  return { hojas, cadenas, fechas };
}

function carreraIndicada(texto) {
  const etiqueta = normalizar(texto).replace(/[_.-]/g, ' ');
  if (/\bsoftware\b|\bsoft\b/.test(etiqueta)) return 'SOFT';
  return /\bti\b|\bt i\b|tecnologias? de la informacion/.test(etiqueta) ? 'TI' : null;
}

export async function importarCohortesExcel(archivo, carrera) {
  const { hojas, cadenas, fechas } = await leerLibroMatricula(archivo);
  const candidatas = [];
  const codigo = carrera?.codigo.replace(/^DEV-/, '').toUpperCase();
  const nombreCarrera = carrera ? normalizar(carrera.nombre).replace(/ \(dev\)$/, '') : '';
  for (const { nombre, filas } of hojas) {
    const titulo = normalizar(nombre ?? '');
    if (carrera && /ingenieria en sistemas|\bpao ?19\b/.test(titulo)) continue;
    if (carrera && carreraIndicada(titulo) && carreraIndicada(titulo) !== codigo) continue;
    let columnas, opcionales;
    const registros = [];
    for (const fila of filas) {
      const celdas = celdasDeFila(fila, cadenas);
      if (!columnas) {
        columnas = identificarColumnas(celdas);
        if (columnas) opcionales = identificarCamposOpcionales(celdas);
        continue;
      }
      const registro = normalizarFila(Number(fila.getAttribute('r')), celdas, columnas, opcionales, fechas);
      if (registro) registros.push(registro);
    }
    if (!columnas || !registros.length) continue;
    candidatas.push({ hoja: nombre, carrera: carrera?.nombre ?? 'Tecnologías de la Información', registros });
  }
  const coincidencias = carrera ? candidatas.filter(({ hoja }) => {
    const titulo = normalizar(hoja ?? '');
    return carreraIndicada(titulo) === codigo || titulo === nombreCarrera;
  }) : [];
  const carreraArchivo = carreraIndicada(archivo.name ?? '');
  if (carrera && !coincidencias.length && carreraArchivo && carreraArchivo !== codigo) {
    throw new Error('El nombre del Excel corresponde a otra carrera. Selecciona la pestaña correcta.');
  }
  const seleccion = coincidencias.length ? coincidencias : candidatas;
  if (seleccion.length > 1) throw new Error('El Excel contiene varias hojas posibles. Conserva solo la hoja que corresponde a la carrera seleccionada.');
  const [resultado] = seleccion;
  if (!resultado) throw new Error('No se encontró una hoja con los encabezados del listado de matrícula y filas de estudiantes.');

  const cantidadPorCedula = new Map();
  for (const { cedula } of resultado.registros) {
    if (cedula) cantidadPorCedula.set(cedula, (cantidadPorCedula.get(cedula) ?? 0) + 1);
  }
  for (const registro of resultado.registros) {
    if (cantidadPorCedula.get(registro.cedula) > 1) registro.incidencias.push('cedula_repetida');
  }
  return resultado;
}

export async function importarMatriculadosCorteExcel(archivo, periodoCorte) {
  const { hojas, cadenas, fechas } = await leerLibroMatricula(archivo);
  const resultado = new Set();
  let hayHistorico = false;
  for (const { nombre, filas } of hojas) {
    const corteDeHoja = /\b(20\d{2}-[12])\b/.exec(nombre)?.[1];
    if (corteDeHoja && corteDeHoja !== periodoCorte) continue;
    let identificacion, periodo, estado;
    const matriculados = new Set();
    for (const fila of filas) {
      const celdas = celdasDeFila(fila, cadenas);
      if (!identificacion) {
        if (identificarColumnas(celdas)) {
          hayHistorico = true;
          break;
        }
        for (const [columna, { texto }] of celdas) {
          const titulo = normalizar(texto);
          if (encabezados.cedula.includes(titulo)) identificacion = columna;
          if (['periodo', 'periodo academico', 'periodo de matricula'].includes(titulo)) periodo = columna;
          if (['matriculado', 'matricula vigente', 'estado de matricula'].includes(titulo)) estado = columna;
        }
        if (!identificacion) {
          periodo = undefined;
          estado = undefined;
        }
        continue;
      }
      const celda = celdas.get(identificacion);
      const cedula = celda && normalizarCedula(celda.texto);
      if (!cedula || (periodo && normalizarPeriodo(celdas.get(periodo), fechas) !== periodoCorte)) continue;
      const matriculado = estado ? normalizarMatricula(celdas.get(estado)?.texto ?? '') : true;
      if (matriculado === null) throw new Error('El listado contiene estados de matrícula sin reconocer para el corte seleccionado.');
      if (matriculado) matriculados.add(cedula);
    }
    for (const cedula of matriculados) resultado.add(cedula);
  }
  if (!resultado.size && hayHistorico) throw new Error('Este archivo es el histórico de seguimiento. Selecciona el listado de matrícula vigente.');
  if (!resultado.size) throw new Error(`No se encontraron cédulas de estudiantes matriculados para ${periodoCorte}.`);
  return resultado;
}

export async function leerCuadriculaCohortes(archivo) {
  const { hojas, cadenas } = await leerLibroMatricula(archivo);
  return hojas.map(({ nombre, ruta, filas }) => {
    const datos = filas.map((fila) => ({
      numero: Number(fila.getAttribute('r')),
      celdas: Object.fromEntries([...celdasDeFila(fila, cadenas, false)].map(([columna, celda]) => [columna, celda.texto])),
    }));
    const columnasUsadas = new Set(datos.flatMap(({ celdas }) => Object.keys(celdas)));
    const indiceColumna = (letras) => [...letras].reduce((indice, letra) => indice * 26 + letra.charCodeAt(0) - 64, 0);
    const columnas = [...columnasUsadas].sort((a, b) => indiceColumna(a) - indiceColumna(b));
    return { nombre, ruta, filas: datos, columnas };
  });
}

export async function actualizarLibroCohortes(archivo, cambios) {
  if (!cambios.size) return archivo;
  const { unzipSync, zipSync, strToU8 } = await import('fflate');
  let descomprimido = 0;
  const partes = unzipSync(new Uint8Array(await archivo.arrayBuffer()), {
    filter: ({ originalSize }) => {
      descomprimido += originalSize;
      if (descomprimido > 80 * 1024 * 1024) throw new Error('El libro descomprimido excede el l\u00edmite de edici\u00f3n.');
      return true;
    },
  });
  for (const [ruta, filas] of cambios) {
    const hoja = leerXml(partes, ruta, NS_LIBRO, 'worksheet');
    for (const fila of elementos(hoja, NS_LIBRO, 'row')) {
      const cambiosFila = filas.get(Number(fila.getAttribute('r')));
      if (!cambiosFila) continue;
      const celdas = new Map(elementos(fila, NS_LIBRO, 'c').map((celda) => [celda.getAttribute('r'), celda]));
      for (const [columna, valor] of cambiosFila) {
        const referencia = `${columna}${fila.getAttribute('r')}`;
        let celda = celdas.get(referencia);
        if (!celda) {
          celda = hoja.ownerDocument.createElementNS(NS_LIBRO, 'c');
          celda.setAttribute('r', referencia);
          const siguiente = elementos(fila, NS_LIBRO, 'c').find((otra) => {
            const letra = /^[A-Z]+/.exec(otra.getAttribute('r') ?? '')?.[0];
            return letra && (letra.length > columna.length || (letra.length === columna.length && letra > columna));
          });
          fila.insertBefore(celda, siguiente ?? null);
        }
        while (celda.firstChild) celda.removeChild(celda.firstChild);
        celda.removeAttribute('t');
        if (!valor) continue;
        const numerico = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(valor) && valor.replace(/\D/g, '').length <= 15;
        if (numerico) {
          const numero = hoja.ownerDocument.createElementNS(NS_LIBRO, 'v');
          numero.textContent = valor;
          celda.appendChild(numero);
        } else {
          celda.setAttribute('t', 'inlineStr');
          const contenedor = hoja.ownerDocument.createElementNS(NS_LIBRO, 'is');
          const texto = hoja.ownerDocument.createElementNS(NS_LIBRO, 't');
          texto.setAttributeNS('http://www.w3.org/XML/1998/namespace', 'xml:space', 'preserve');
          texto.textContent = valor;
          contenedor.appendChild(texto);
          celda.appendChild(contenedor);
        }
      }
    }
    partes[ruta] = strToU8(new XMLSerializer().serializeToString(hoja.ownerDocument));
  }
  return new File([zipSync(partes)], archivo.name, { type: archivo.type });
}

export function archivoDeCohortes({ nombre, libroBase64 }) {
  return new File([Uint8Array.from(atob(libroBase64), (caracter) => caracter.charCodeAt(0))], nombre,
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export function leerBase64Cohortes(archivo) {
  return new Promise((resolver, rechazar) => {
    const lector = new FileReader();
    lector.onerror = () => rechazar(new Error('No se pudo preparar el archivo para guardarlo.'));
    lector.onload = () => resolver(String(lector.result).split(',')[1]);
    lector.readAsDataURL(archivo);
  });
}
