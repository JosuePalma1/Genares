import { strToU8, zipSync } from 'fflate';
import { COLUMNAS_PLANTILLA_RUBRICA, MARCA_PLANTILLA_RUBRICA } from '../../domain/plantillaRubrica';

const escapar = (texto) => texto.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const parrafo = (texto) => `<w:p><w:r><w:t>${escapar(texto)}</w:t></w:r></w:p>`;
const fila = (celdas) => `<w:tr>${celdas.map((texto) => `<w:tc>${parrafo(texto)}</w:tc>`).join('')}</w:tr>`;
const xml = (texto) => strToU8(`<?xml version="1.0" encoding="UTF-8"?>${texto}`);

export function plantillaRubricaWord() {
  const filas = [
    COLUMNAS_PLANTILLA_RUBRICA,
    ['Escrita', 'Trabajo', '5', '', 'Presentación', 'Describe el proyecto', '2'],
    ['', '', '', '', '', 'Justifica el problema', '3'],
    ['Oral', 'Estudiante', '5', '', 'Defensa', 'Sustenta la propuesta', '5'],
  ];
  return new Blob([zipSync({
    '[Content_Types].xml': xml('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    '_rels/.rels': xml('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    'word/document.xml': xml(`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
      ${parrafo(MARCA_PLANTILLA_RUBRICA)}${parrafo('Plantilla de rúbrica Genares')}
      ${parrafo('Reemplaza los ejemplos y agrega filas dentro de la tabla. Deja Etapa y Categoría vacías cuando continúen las de la fila anterior. Conserva la primera línea y los encabezados de columna.')}
      ${parrafo('Usa Trabajo o Estudiante como ámbito. Deja todos los pesos vacíos para sumar puntos, o completa los pesos de todas las etapas hasta sumar 100 %.')}
      <w:tbl><w:tblPr><w:tblBorders><w:top w:val="single"/><w:left w:val="single"/><w:bottom w:val="single"/><w:right w:val="single"/><w:insideH w:val="single"/><w:insideV w:val="single"/></w:tblBorders></w:tblPr>
      <w:tblGrid>${[1400, 1400, 1100, 1000, 1600, 3000, 900].map((ancho) => `<w:gridCol w:w="${ancho}"/>`).join('')}</w:tblGrid>${filas.map(fila).join('')}</w:tbl>
      <w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="900" w:right="900" w:bottom="900" w:left="900"/></w:sectPr>
    </w:body></w:document>`),
  })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
