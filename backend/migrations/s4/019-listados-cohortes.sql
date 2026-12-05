CREATE TABLE IF NOT EXISTS s4.listados_cohortes (
  carrera varchar(30) NOT NULL,
  version integer NOT NULL CHECK (version > 0),
  nombre varchar(255) NOT NULL,
  registros jsonb NOT NULL CHECK (jsonb_typeof(registros) = 'array'),
  actor varchar(255) NOT NULL,
  guardado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (carrera, version)
);

GRANT SELECT, INSERT ON s4.listados_cohortes TO genares;
