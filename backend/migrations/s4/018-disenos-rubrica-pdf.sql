CREATE TABLE s4.disenos_rubrica_pdf (
  version integer PRIMARY KEY CHECK (version > 0),
  diseno jsonb NOT NULL CHECK (jsonb_typeof(diseno) = 'object'),
  publicado_en timestamptz NOT NULL DEFAULT now(),
  publicado_por text NOT NULL
);

ALTER TABLE s4.versiones_rubrica ADD COLUMN diseno_pdf jsonb;

DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'genares') THEN
    GRANT SELECT, INSERT ON s4.disenos_rubrica_pdf TO genares;
  END IF;
END $$;
