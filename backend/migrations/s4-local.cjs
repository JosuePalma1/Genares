const { readFile, readdir } = require('node:fs/promises');
const { join } = require('node:path');
const { Client } = require('pg');
const { createInterface } = require('node:readline/promises');
const { Writable } = require('node:stream');

const backend = join(__dirname, '..');
const base = join(backend, '../docs/s4/base-datos-dev');
const dbname = 'genares_integrado_dev';
const semillas = [
  '001_catalogos_y_personas_dev.sql',
  '002_integracion_s2_s3_s4_dev.sql',
  '003_escenarios_evaluaciones_cronograma_dev.sql',
];

// Parches publicados antes del historial de migraciones. Conservan sus rutas originales.
const parches = [
  's4-escalas-calificacion',
  'permisos-consulta-mer',
  'permisos-operacion-s4',
  's4-retencion-visibilidad-auditoria',
  's4-correccion-calificaciones',
  's4-sesion-evaluacion-oral',
  's4-asignacion-rubrica-proceso',
  'configuracion-flujo',
  'convocatorias-individuales',
  'excepciones-programacion',
  'reemplazos-correcciones',
  'oral-sin-sustentacion',
  's4-horario-programacion',
  's4-indices-rendimiento',
].map((nombre, indice) => ({
  id: `${String(indice + 1).padStart(3, '0')}-${nombre}`,
  ruta: join(backend, 'fixtures', nombre + '.sql'),
}));

const carpeta = join(__dirname, 's4');
const revisionesCohortes = {
  id: '016-revisiones-cohortes',
  ruta: join(backend, 'src/modules/s4-calificaciones/seguimiento/revisiones-cohortes.sql'),
};

async function ejecutarSql(db, ruta) {
  const sql = (await readFile(ruta, 'utf8')).replace(/^\uFEFF/, '');
  // Los scripts antiguos incluyen su propia transaccion al ejecutarlos en pgAdmin.
  // El ejecutor controla la transaccion junto con el registro de migraciones.
  const cuerpo = sql.replace(/^BEGIN;[ \t]*\r?$/m, '').replace(/^COMMIT;[ \t]*\r?$/m, '');
  return db.query(cuerpo);
}

async function conectar() {
  const opciones = {
    database: dbname,
    user: process.env.PGUSER || 'postgres',
    host: process.env.PGHOST || '127.0.0.1',
    connectionTimeoutMillis: 5000,
  };
  async function abrir(password) {
    const db = new Client({ ...opciones, password });
    try {
      await db.connect();
      return db;
    } catch (error) {
      await db.end();
      throw error;
    }
  }

  try {
    return await abrir(process.env.PGPASSWORD);
  } catch (error) {
    if (process.env.PGPASSWORD || !/client password must be a string|no password supplied/.test(error.message)) {
      throw error;
    }
    if (!process.stdin.isTTY) {
      throw new Error('PostgreSQL requiere contraseña. Ejecuta el comando en una terminal interactiva o configura PGPASSFILE.');
    }
  }

  const salidaSilenciada = new Writable({ write(_datos, _codificacion, listo) { listo(); } });
  const lectura = createInterface({ input: process.stdin, output: salidaSilenciada, terminal: true });
  let password;
  try {
    process.stderr.write(`Contraseña de PostgreSQL para ${opciones.user}: `);
    password = await lectura.question('');
  } finally {
    lectura.close();
    process.stderr.write('\n');
  }
  if (!password) throw new Error('No se ingresó una contraseña.');
  return abrir(password);
}

async function ejecutar() {
  const [modo, ...opciones] = process.argv.slice(2);
  const cargarSemillas = opciones.length === 1 && opciones[0] === '--datos-dev' && modo === 'instalar';
  if (!['instalar', 'actualizar'].includes(modo) || (opciones.length && !cargarSemillas)) {
    throw new Error('Uso: node backend/migrations/s4-local.cjs instalar [--datos-dev] | actualizar');
  }
  const archivos = (await readdir(carpeta)).filter((nombre) => /^\d{3,}-[\w-]+\.sql$/.test(nombre));
  const migraciones = [...parches, revisionesCohortes, ...archivos.map((nombre) => ({
    id: nombre.slice(0, -4), ruta: join(carpeta, nombre),
  }))].sort((a, b) => Number(a.id.split('-')[0]) - Number(b.id.split('-')[0]));
  const numeros = migraciones.map(({ id }) => Number(id.split('-')[0]));
  if (new Set(numeros).size !== numeros.length) throw new Error('Hay numeros de migracion repetidos.');

  const db = await conectar();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(739402160)');
    const { rows: [estado] } = await db.query(`SELECT
      EXISTS (SELECT 1 FROM pg_namespace WHERE nspname IN ('gen','s1','s2','s3','s4')) AS ocupado,
      to_regclass('s4.versiones_rubrica') IS NOT NULL AS instalada`);
    if (modo === 'instalar') {
      if (estado.ocupado) throw new Error('La base ya contiene esquemas de Genares. Usa actualizar.');
      await ejecutarSql(db, join(base, 'instalacion_inicial_dev.sql'));
      if (cargarSemillas) {
        for (const archivo of semillas) await ejecutarSql(db, join(base, archivo));
      }
    } else if (!estado.instalada) {
      throw new Error('Falta el esquema base de Genares. Usa instalar en una base vacia.');
    }

    await db.query(`CREATE TABLE IF NOT EXISTS s4.migraciones_locales (
      id text PRIMARY KEY,
      aplicada_en timestamptz NOT NULL DEFAULT now()
    )`);
    const { rows } = await db.query('SELECT id FROM s4.migraciones_locales');
    const aplicadas = new Set(rows.map(({ id }) => id));
    if (!aplicadas.size) await ejecutarSql(db, join(base, '004_rol_aplicacion_genares_dev.sql'));
    const nuevas = [];
    for (const { id, ruta } of migraciones) {
      if (aplicadas.has(id)) continue;
      try {
        await ejecutarSql(db, ruta);
        await db.query('INSERT INTO s4.migraciones_locales (id) VALUES ($1)', [id]);
        nuevas.push(id);
      } catch (error) {
        throw new Error(`${id}: ${error.message}`, { cause: error });
      }
    }
    await db.query('COMMIT');
    console.log(nuevas.length ? `Migraciones aplicadas: ${nuevas.join(', ')}` : 'La base ya tiene todas las migraciones.');
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  } finally {
    await db.end();
  }
}

ejecutar().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
