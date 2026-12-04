ALTER TABLE s4.versiones_rubrica
  DROP CONSTRAINT IF EXISTS versiones_rubrica_escala_final_check,
  ADD CONSTRAINT versiones_rubrica_escala_final_check CHECK (escala_final BETWEEN 1 AND 999);

ALTER TABLE s4.actas_archivadas
  DROP CONSTRAINT IF EXISTS actas_archivadas_escala_final_check,
  ADD CONSTRAINT actas_archivadas_escala_final_check CHECK (escala_final BETWEEN 1 AND 999);

ALTER TABLE s4.textos_calificacion
  ADD COLUMN escala_predeterminada smallint NOT NULL DEFAULT 10
  CHECK (escala_predeterminada BETWEEN 1 AND 999);
