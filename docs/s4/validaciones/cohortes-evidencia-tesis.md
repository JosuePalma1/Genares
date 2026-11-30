# Evidencia de resultados del reporte de cohortes de TI

## Texto para la sección de resultados y validación

El reporte de cohortes de Genares automatiza la lectura del Excel histórico que Secretaría utilizaba para revisar ingresos y graduaciones. La aplicación normaliza períodos, separa las vías de ingreso y compara las graduaciones con la duración de la malla más tres semestres de gracia. El usuario puede fijar un corte y filtrar por cohorte y tipo de ingreso.

En la prueba técnica con el archivo entregado y corte 2026-1, el reporte procesó 1.583 registros en 17 cohortes. Identificó 1.400 ingresos regulares incluidos y 336 graduaciones de esos ingresos. De ellas, 281 cumplían el plazo y 55 lo superaban. En la cohorte 2019-2, la tasa observada fue 49,45 % (45 graduaciones dentro del plazo entre 91 ingresos regulares incluidos).

![Panel de cohortes de TI al corte 2026-1, filtrado por 2019-2](cohortes-ti-corte-2026-1.png)

**Figura.** Dashboard de cohortes de TI con el Excel entregado, corte 2026-1 y filtro de ingreso 2019-2. Las tarjetas muestran los totales de la selección. Los gráficos presentan la tasa observada y la distribución por plazo de graduación. También se muestran los 21 registros de la cohorte pendientes de conciliación por cédula repetida.

La prueba verifica los cálculos de graduación con la fuente disponible. La validación institucional de deserción y reingreso requiere procesar el listado completo del SGA para el mismo corte, incluyendo los egresados que cursaban la unidad de titulación, y contrastar el resultado con Secretaría.

Los pasos y el estado de aceptación están en [Pruebas y plan de aceptación](../PRUEBAS-Y-PLAN-DE-ACEPTACION.md#aceptación-del-reporte-de-cohortes-de-ti).
