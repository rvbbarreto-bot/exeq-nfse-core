-- Wizard NFS-e (Emissor Nacional) — persiste blocos opcionais da emissão para auditoria.
-- Não altera o payload enviado ao Focus/Betha (mapeamento é épico separado).
ALTER TABLE exeq_core.nf_issue
  ADD COLUMN IF NOT EXISTS tomador_location VARCHAR(32),
  ADD COLUMN IF NOT EXISTS intermediary JSONB,
  ADD COLUMN IF NOT EXISTS service_details JSONB,
  ADD COLUMN IF NOT EXISTS values_details JSONB,
  ADD COLUMN IF NOT EXISTS municipal_tax_details JSONB,
  ADD COLUMN IF NOT EXISTS federal_tax_details JSONB,
  ADD COLUMN IF NOT EXISTS approx_tax_strategy VARCHAR(64),
  ADD COLUMN IF NOT EXISTS simples_nacional_rate NUMERIC(5, 2);
