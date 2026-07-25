-- Catálogo nacional de referência (Anexo B NFS-e Nacional).
-- GLOBAL: sem tenant_id e sem RLS — distinto de exeq_core.service_catalog_items (por tenant).

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS exeq_core.national_service_catalog (
  codigo VARCHAR(8) PRIMARY KEY,
  grupo TEXT NOT NULL,
  subgrupo TEXT NOT NULL,
  descricao TEXT NOT NULL,
  busca_rapida TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS exeq_core.national_nbs_catalog (
  codigo VARCHAR(16) PRIMARY KEY,
  descricao TEXT NOT NULL,
  busca_rapida TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_national_service_catalog_busca_trgm
  ON exeq_core.national_service_catalog USING gin (busca_rapida gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_national_nbs_catalog_busca_trgm
  ON exeq_core.national_nbs_catalog USING gin (busca_rapida gin_trgm_ops);

GRANT SELECT ON exeq_core.national_service_catalog TO exeq_app;
GRANT SELECT ON exeq_core.national_nbs_catalog TO exeq_app;
