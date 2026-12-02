# Cohortes, deserción y permanencia

Ejemplos con datos ficticios para la [subtarea 2.2](PENDIENTES.md#subtareas-de-cohortes-deserción-y-permanencia). Los criterios marcados como propuesta quedan sujetos al contraste con Secretaría.

## Reglas y criterios de cálculo

| Tema | Criterio |
| --- | --- |
| Ingreso elegible | Ingreso regular a primer nivel con cupo normal en la carrera de la cohorte. Se excluyen del cálculo de cohorte buena la homologación externa y el ingreso por cambio de carrera. Si falta la vía de ingreso, la elegibilidad queda por verificar. |
| Duración y gracia | La malla actual tiene 8 semestres y la antigua, 9. La tolerancia es de hasta 3 semestres, incluyendo el último. Los límites son los semestres 11 y 12, respectivamente. |
| Versión de malla | Usar **Pensum / Malla** si está informado. Si falta en el Excel de TI, aplicar 9 semestres para ingresos de 2018-1 a 2021-2 y 8 desde 2022-1. Si hay un pensum explícito sin equivalencia conocida, dejar pendiente el plazo individual en los casos donde cambie el resultado. |
| Conteo de semestres | **Propuesta.** El período oficial de ingreso cuenta como semestre 1. Avanzar según el orden del calendario académico de la carrera, incluyendo semestres sin matrícula. Un hueco en el calendario disponible requiere completar la secuencia oficial antes de calcular el plazo. |
| Deserción | Registrar la deserción en el tercer semestre consecutivo con ausencia de matrícula confirmada. Un semestre sin información impide comprobar una racha que lo incluya. **Propuesta.** Detener el seguimiento de ausencias desde la graduación oficial. |
| Permanencia y reingreso | Una matrícula posterior a una deserción confirmada devuelve al estudiante al estado de permanencia. Se conserva el período de deserción y el de reingreso. La graduación después de ese reingreso queda fuera de la cohorte buena, incluso dentro del plazo. |
| Tasa de cohorte buena | Para el seguimiento con el Excel, dividir las graduaciones informadas dentro del plazo entre los ingresos regulares incluidos de la cohorte. Excluir del numerador los reingresos confirmados. Las cédulas repetidas y vías ambiguas quedan fuera del denominador hasta conciliarlas. Mostrar por separado los casos pendientes. |
| Período de corte y cohortes abiertas | Incluir los eventos conocidos hasta el corte elegido. Mostrar «En curso» mientras la cohorte no complete la duración base. Desde el último semestre base se muestra la tasa acumulada, que puede aumentar con graduaciones dentro de los 3 semestres de gracia. La tasa de seguimiento queda sujeta al contraste de Secretaría para su validación institucional. |

## Ejemplos de graduación

Todos los casos de esta tabla tienen ingreso ficticio en **2020-1**, con dos períodos académicos ordinarios por año. Por ejemplo, 2020-2 es el semestre 2, 2023-2 es el 8 y 2024-1 es el 9.

| Caso | Datos | Resultado esperado |
| --- | --- | --- |
| G1 | Ingreso regular, malla de 8, graduación en 2023-2 (semestre 8). | Cuenta dentro del plazo base. |
| G2 | Ingreso regular, malla de 8, graduación en 2025-1 (semestre 11). | Cuenta en el último semestre de gracia. |
| G3 | Ingreso regular, malla de 8, graduación en 2025-2 (semestre 12). | Graduación fuera de plazo. |
| G4 | Ingreso regular, malla de 9, graduación en 2024-1 (semestre 9). | Cuenta dentro del plazo base. |
| G5 | Ingreso regular, malla de 9, graduación en 2025-2 (semestre 12). | Cuenta en el último semestre de gracia. |
| G6 | Ingreso regular, malla de 9, graduación en 2026-1 (semestre 13). | Graduación fuera de plazo. |
| G7 | Ingreso por homologación externa y graduación en 2023-2. | Excluido de la tasa. |
| G8 | Ingreso por cambio de carrera y graduación en 2023-2. | Excluido de la tasa de la carrera receptora. |
| G9 | Ingreso regular, malla de 8, deserción y reingreso confirmados antes de la graduación en 2025-1. | Graduación dentro del plazo, excluida del numerador por reingreso. |
| G10 | Vía de ingreso sin confirmar y graduación en 2023-2. | Elegibilidad pendiente. |

**Transición de 2022 en TI.** Para un ingreso en 2022-1 que empezó en la malla de 9 semestres y fue migrado al pensum rediseñado, el último período elegible es 2027-1 (8 + 3, contando desde el ingreso original). Para un ingreso en 2021-2 que conservó el pensum anterior, el último período elegible es también 2027-1 (9 + 3). El año de ingreso sirve de contexto, y el pensum del SGA determina el plazo. La homologación interna por cambio de pensum conserva la elegibilidad de un ingreso regular. La exclusión por homologación externa se aplica a la vía de ingreso.

**Ejemplo de tasa.** En una cohorte ficticia formada por G1, G2, G3, G7, G8 y G9, con corte completo en 2025-2, la propuesta da 2 graduaciones elegibles de 4 ingresos regulares (50 %). Si se consulta la misma cohorte con corte en 2024-2, solo se conoce la graduación de G1 y el avance es provisional (1 de 4). Una cohorte formada solo por G7 y G8 se muestra como «No aplica».

## Ejemplos de deserción y permanencia

Cada estudiante de los ejemplos es de ingreso regular y se matriculó en 2023-1. «Sin matrícula» significa que la ausencia está confirmada para la carrera y el semestre. La secuencia de períodos va de izquierda a derecha.

| Caso | 2023-2 | 2024-1 | 2024-2 | 2025-1 | Resultado esperado |
| --- | --- | --- | --- | --- | --- |
| D1 | Sin matrícula | Sin matrícula | Matrícula | Matrícula | Dos ausencias. Sigue en permanencia y no se registra reingreso por deserción. |
| D2 | Sin matrícula | Sin matrícula | Sin matrícula | Sin matrícula | Deserción desde 2024-2, con el tercer semestre consecutivo. |
| D3 | Sin matrícula | Sin matrícula | Sin matrícula | Matrícula | Deserción en 2024-2, reingreso en 2025-1 y estado de permanencia desde el reingreso. Se conserva el episodio de deserción. |
| D4 | Sin matrícula | Sin información | Sin matrícula | Sin matrícula | No hay tres ausencias consecutivas comprobadas. La evaluación queda pendiente por el período sin información. |
| D5 | Matrícula | Sin matrícula | Sin matrícula | Período posterior al corte | Al corte de 2024-2 hay dos ausencias. El siguiente período queda fuera del cálculo. |

### Uso de Observación y de la matrícula del corte

Según la explicación de Secretaría compartida por el usuario, **Observación** registra el último semestre con matrícula antes de una pausa. Al volver a matricularse, el estudiante conserva esa referencia histórica. Para estudiantes regulares sin graduación informada, cruzar ese valor con la matrícula del período de corte de la carrera.

El seguimiento de Secretaría usa **2026-1**. El listado debe cubrir todos los niveles de TI y a los egresados matriculados en titulación. El reporte solicita confirmar la cobertura antes de usar la ausencia de una cédula como ausencia de matrícula. Para reproducir un resultado histórico, usar el listado del semestre consultado.

| Matrícula al corte | Evidencia | Resultado esperado |
| --- | --- | --- |
| Sin matrícula confirmada | Tres semestres consecutivos sin matrícula después de Observación. El semestre del corte cuenta si su ausencia está confirmada. | Deserción desde el tercer semestre sin matrícula. |
| Con matrícula confirmada | Al menos tres semestres consecutivos sin matrícula antes de la matrícula de regreso. | Permanencia por reingreso. Conservar el episodio de deserción. Si el listado solo acredita que el estudiante está activo al corte, registrar el período exacto de reingreso cuando exista evidencia de la primera matrícula posterior a la pausa. |
| Con matrícula confirmada | Observación vacía o matrícula previa en el semestre inmediato anterior, sin un episodio de deserción acreditado. | Estudiante regular en curso al corte. |
| Sin información | Falta la cobertura del corte o la evidencia para reconstruir la pausa. | Dejar pendiente la clasificación que dependa de esos datos. |

**Ejemplo al límite.** Con última matrícula en 2024-2, las ausencias confirmadas en 2025-1, 2025-2 y 2026-1 producen deserción en 2026-1. Si la matrícula de regreso es en 2026-1, solo hubo dos semestres sin matrícula. Si la primera matrícula de regreso es en 2026-2 y se confirmaron las tres ausencias, se registra reingreso en 2026-2.

Cuando la fuente es el listado al corte y falta el detalle histórico, el cruce operativo marca reingreso si el estudiante está matriculado y la distancia desde Observación o su última matrícula conocida es de al menos tres períodos. Si la distancia es exactamente tres, el corte acredita que está matriculado y la fecha de deserción queda sin determinar. Para el estudiante ausente del listado completo, se usa la última matrícula o el período de ingreso si Observación está vacía y falta otro antecedente. Con tres períodos o más de distancia se clasifica deserción según la regla de seguimiento. Si existe historial semestral completo se aplica la racha confirmada del historial.

## Alcance del reporte con el Excel entregado

El Excel de TI es la fuente del seguimiento. La importación reconoce períodos compactos como `20191`, fechas de Excel y variantes de tipo de ingreso. En esta fuente, un tipo vacío, regular, cupo normal o nivelación se lee como ingreso regular. Se excluyen las vías que indican homologación o cambio de carrera, incluida la variante «Homlogante externo». La migración de pensum de un ingreso regular conserva su vía de ingreso.

En filas sin graduación, se cruza Observación o la última matrícula disponible con la columna de matrícula del corte. Si esa columna falta, se puede cargar un listado completo de las cédulas matriculadas en TI para ese período. La matrícula del regreso se excluye del conteo de ausencias. El estado queda por verificar si falta la matrícula al corte o un dato necesario para clasificar la pausa.

## Contraste con el Excel entregado

Para el corte **2026-1**, se comparó la salida inicial del sistema con un conteo independiente de las celdas del Excel. Esta tabla conserva ese resultado anterior a las reglas de importación actualizadas.

| Resultado al corte | Total | Cómo se interpreta |
| --- | ---: | --- |
| Ingresos regulares identificados | 1.307 | Cédula única, período válido y vía de ingreso regular consignada. |
| Registros excluidos por vía de ingreso | 50 | Homologación externa o cambio de carrera, con identificación conciliada. |
| Elegibilidad por verificar | 225 | 88 filas con cédula repetida y 137 con vía de ingreso sin confirmar, sin contar las ya marcadas por cédula repetida. |
| Fila sin período de ingreso válido | 1 | Queda sin cohorte asignada. |
| Filas con ingreso posterior al corte | 55 | Corresponden a 2026-2. |
| Graduaciones de ingresos regulares | 283 | 195 en hasta 11 semestres, 40 en 12 semestres y 48 en 13 o más. |
| Ingresos regulares con estado por verificar | 1.024 | Incluyen una graduación con período sin resolver. Falta información para confirmar el estado de matrícula y los episodios de deserción o reingreso. |

Las pruebas con datos ficticios verifican el último semestre de gracia, la graduación fuera de plazo, la pausa de dos semestres, la deserción tras tres ausencias confirmadas y el reingreso. También verifican que los períodos desconocidos no se cuenten como ausencias, que una cohorte abierta no publique una tasa final y que se respete el período de corte.

Con las reglas actualizadas y el mismo corte, el reporte muestra 1.400 ingresos regulares incluidos, 336 graduaciones de esos ingresos, 281 dentro del plazo y 55 fuera. Hay 89 filas pendientes por cédula repetida. En 2018-1 y 2018-2 se obtienen 33 y 52 graduaciones dentro del plazo, respectivamente. La tasa de 2019-2 es 45 de 91 (49,45 %). La copia local sigue sin un listado de matrícula al corte.

Con corte 2026-1, la tasa acumulada es 27,72 % en 2021-1, 35,58 % en 2021-2, 3,41 % en 2022-1 y 0,00 % en 2022-2. Las cohortes de 2023-1 a 2026-1 siguen «En curso». Secretaría y Superusuario pueden seleccionar el período y la vía de ingreso de una cédula. La API conserva las versiones en PostgreSQL. Al cargar otro Excel, se aplica la decisión cuando la cédula y el período identifican una única fila. Las coincidencias ambiguas requieren revisión. Los pasos para habilitar el almacenamiento están en la [guía local](instalacion/local.md#persistencia-de-revisiones-de-cohortes).

## Contraste con el cálculo manual

El Excel local permite revisar períodos y tipos de ingreso, graduación y el semestre registrado como Observación. Las fórmulas encontradas corresponden a la numeración de filas. Falta el resultado manual que permita comparar la tasa y los estados con Secretaría. [Revisión del Excel y el MER](PENDIENTES.md#revisión-del-excel-y-el-mer-21)

Para cerrar el contraste, tomar de ese cálculo una cohorte con ventana vencida y otra abierta. Comparar el total de ingresos regulares, las categorías excluidas, las graduaciones dentro del plazo, el denominador y el período de corte. Para deserción y permanencia, cruzar Observación con el listado de matrícula de ese semestre, que falta en la copia local, y comprobar las rachas de ausencia y la matrícula posterior.

### Hallazgos de la transcripción de Secretaría

- **Graduación.** Secretaría explica que la cohorte se agrupa por semestre de ingreso. Para la tasa de cohorte buena identifica como elegibles a quienes entraron a primer nivel con cupo regular, con exclusión de la homologación externa. Al describir el cálculo manual menciona cuatro tramos de graduación: duración normal, primer semestre adicional, segundo y tercero. El dashboard actual reúne esos resultados en un solo grupo dentro del plazo. Falta confirmar si se deben presentar los cuatro conteos por separado o también como acumulados.
- **Ejemplo de 2018-1.** La transcripción sitúa la salida de la primera cohorte en 2022-2 y menciona 2024-1 como máximo. El conteo inclusivo del sistema, con nueve semestres más tres de gracia, sitúa el noveno semestre en 2022-1 y el máximo en 2023-2. Conviene pedir un ejemplo escrito del período normal y los tres adicionales antes de ajustar el corte histórico. También se menciona que algunos estudiantes necesitaron un semestre de nivelación al cambiar de malla.
- **Deserción y permanencia.** La conversación menciona tres semestres sin matrícula para deserción y describe como permanencia a un estudiante que volvió a matricularse. Uno de los ejemplos corresponde a una homologación externa. El dashboard actual calcula los estados de matrícula para ingresos regulares incluidos. Queda por confirmar si Secretaría quiere que el indicador de permanencia incluya todas las vías de ingreso o si el ejemplo era solo ilustrativo.
- **Cédulas repetidas.** La transcripción no establece cuál de dos filas con distinto período de ingreso corresponde a la cohorte. Si difieren los conteos de Secretaría y del sistema, usar casos concretos del Excel para revisar el período que se debe contar.
