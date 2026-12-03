BEGIN;

ALTER TABLE s4.versiones_rubrica
  ADD COLUMN IF NOT EXISTS encabezado_institucional text,
  ADD COLUMN IF NOT EXISTS subtitulo_modalidad text;

ALTER TABLE s4.etapas_rubrica
  ADD COLUMN IF NOT EXISTS titulo_presentacion text,
  ADD COLUMN IF NOT EXISTS etiqueta_parte text;

COMMENT ON COLUMN s4.etapas_rubrica.etiqueta_parte IS
  'NULL usa el valor por defecto de la etapa. Una cadena vacía oculta la etiqueta.';

COMMIT;
