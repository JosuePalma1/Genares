# Base de datos de desarrollo

Scripts para crear desde cero la base local `genares_integrado_dev` con el MER unificado (`gen`, `s1`, `s2`, `s3`, `s4`) y datos de prueba.

**Solo para desarrollo.** Todos los datos son ficticios: personas, códigos y matrículas llevan el prefijo `DEV` y los correos usan el dominio reservado `.invalid`. No representan datos institucionales. La única excepción es la rúbrica: `002` carga la rúbrica vigente de Proyecto Integrador tal como está en la plantilla oficial. Para cargarla en otra base, usa `backend/fixtures/s4-rubrica-vigente-proyecto-integrador.sql`. Los datos de S1, S2 y S3 son simulados para que S4 pueda probarse; sus equipos siguen siendo los dueños de esos esquemas.

## Archivos

| Archivo | Contenido | ¿Se puede repetir? |
| --- | --- | --- |
| `instalacion_inicial_dev.sql` | Esquemas, tablas, claves foráneas, reglas de integración S2–S3–S4 y campos de presentación de rúbricas por versión y etapa. | **No.** Solo en una base vacía. |
| `001_catalogos_y_personas_dev.sql` | Carreras, modalidad, período, roles, personas, usuarios, docentes y estudiantes. | Sí. |
| `002_integracion_s2_s3_s4_dev.sql` | Tema, bina e individual de S2; tribunal de S3; **rúbrica vigente de Proyecto Integrador** (versión `V1`, 5 + 5, copiada de la plantilla oficial) y procesos de S4. | Solo antes de instalar la retención de S4 (ver abajo). |
| `003_escenarios_evaluaciones_cronograma_dev.sql` | Evaluaciones escritas cerradas y dos sustentaciones en aulas distintas. | Solo antes de instalar la retención de S4 (ver abajo). |
| `004_rol_aplicacion_genares_dev.sql` | Rol de aplicación `genares` (sin contraseña) y su acceso básico: esquemas, lecturas y columnas de evaluaciones. | Sí. No modifica un rol existente. |

## Instalar o actualizar

Desde la raíz del repositorio, instala las dependencias con `npm --prefix backend ci`. Crea una base vacía llamada `genares_integrado_dev` en PostgreSQL para una instalación nueva. Usa el rol administrador para ejecutar estos comandos. Puedes ajustar el host, puerto y usuario con `PGHOST`, `PGPORT` y `PGUSER`. Si PostgreSQL solicita contraseña, el comando la pide en la terminal sin mostrarla. Para ejecuciones no interactivas puedes configurar `PGPASSFILE`.

| Operación | Comando desde la raíz |
| --- | --- |
| Instalar el esquema en una base vacía | `node backend/migrations/s4-local.cjs instalar` |
| Instalar con escenarios de prueba | `node backend/migrations/s4-local.cjs instalar --datos-dev` |
| Actualizar la base local existente | `node backend/migrations/s4-local.cjs actualizar` |

El primer comando de actualización aplica los parches históricos repetibles y los registra en `s4.migraciones_locales`. Las siguientes ejecuciones aplican solo los pendientes. Si falla un paso, se revierten los cambios y registros de esa ejecución. La actualización conserva los datos académicos existentes.

Tras una instalación nueva, define la contraseña del rol `genares` en PostgreSQL y usa esa misma contraseña en `backend/.env`.

### Cambios de esquema nuevos

Agrega un SQL numerado en [`backend/migrations/s4`](../../../backend/migrations/s4), con el siguiente número libre desde 019. El ejecutor abre la transacción y registra su aplicación. Los cambios posteriores a una migración publicada van en un archivo nuevo. Los datos de demostración se cargan de forma explícita con `--datos-dev`.

Este ejecutor es para la base local. La adopción de estas migraciones en el servidor institucional requiere contrastarlas con el MER y los permisos de ese servidor.

## Detalles a tener en cuenta

- **`revision` en carreras y modalidades.** S4 usa esta columna para detectar si alguien cambió una carrera o modalidad mientras se llenaba un formulario, y rechaza valores vacíos. `001` las inserta con `revision = 1`. Si tu base se creó con una versión anterior de `001` (con `revision` en `NULL`), vuelve a ejecutar `001`: completa solo las revisiones vacías y no cambia las demás.
- **`002` y `003` no se repiten tras instalar la retención.** `s4-retencion-visibilidad-auditoria.sql` impide ampliar una rúbrica ya usada y agregar puntajes a evaluaciones cerradas. Los disparadores se ejecutan antes de que PostgreSQL resuelva `ON CONFLICT DO NOTHING`, así que volver a ejecutar `002` o `003` termina en error aunque las filas ya existan. Para regenerar esos datos, crea la base de nuevo desde el paso 1.
- **Estados de `TEXT`.** Los enumerados del MER se guardan como `TEXT` provisional hasta que cada equipo propietario defina sus valores.
