ALTER TABLE s4.versiones_rubrica
  ADD COLUMN IF NOT EXISTS encabezado_institucional text,
  ADD COLUMN IF NOT EXISTS subtitulo_modalidad text;

ALTER TABLE s4.etapas_rubrica
  ADD COLUMN IF NOT EXISTS titulo_presentacion text,
  ADD COLUMN IF NOT EXISTS etiqueta_parte text;

COMMENT ON COLUMN s4.etapas_rubrica.etiqueta_parte IS
  'NULL usa el valor por defecto de la etapa. Una cadena vacía oculta la etiqueta.';

CREATE TABLE IF NOT EXISTS s4.textos_calificacion (
  id smallint PRIMARY KEY CHECK (id = 1),
  encabezado varchar(240) NOT NULL,
  escrita varchar(220) NOT NULL,
  oral varchar(220) NOT NULL,
  formato_parte varchar(72) NOT NULL
);

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'genares') THEN
    GRANT SELECT, INSERT, UPDATE ON s4.textos_calificacion TO genares;
  END IF;
END $$;
