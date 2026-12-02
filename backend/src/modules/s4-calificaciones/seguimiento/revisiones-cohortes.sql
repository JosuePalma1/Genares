-- Aplicar una vez con el propietario del esquema S4 en el entorno autorizado.
CREATE TABLE IF NOT EXISTS s4.revisiones_elegibilidad_cohortes_ti (
  cedula varchar(10) NOT NULL CHECK (cedula ~ '^[0-9]{10}$'),
  version integer NOT NULL CHECK (version > 0),
  periodo_ingreso varchar(6) CHECK (periodo_ingreso ~ '^20[0-9]{2}-[12]$'),
  tipo_ingreso varchar(24) CHECK (tipo_ingreso IN (
    'regular', 'homologacion_externa', 'homologacion_interna', 'cambio_carrera'
  )),
  actor varchar(255) NOT NULL,
  registrada_en timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pk_revisiones_elegibilidad_cohortes_ti PRIMARY KEY (cedula, version),
  CONSTRAINT ck_revisiones_elegibilidad_cohortes_ti_decision
    CHECK ((periodo_ingreso IS NULL) = (tipo_ingreso IS NULL))
);

GRANT SELECT, INSERT ON s4.revisiones_elegibilidad_cohortes_ti TO genares;
