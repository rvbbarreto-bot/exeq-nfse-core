-- RFC-0020 Sprint 3 — aprovações contador (tax_catalog_approvals)

CREATE TABLE IF NOT EXISTS exeq_core.tax_catalog_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES exeq_core.tenants(id),
  catalog_id UUID NOT NULL REFERENCES exeq_core.tax_rule_catalogs(id) ON DELETE CASCADE,
  gate_id VARCHAR(64) NOT NULL,
  approver_user_id UUID NOT NULL REFERENCES exeq_core.users(id),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  signature_ref CHAR(64) NOT NULL,
  comment TEXT,
  UNIQUE (catalog_id, gate_id)
);

CREATE INDEX IF NOT EXISTS idx_catalog_approvals_tenant
  ON exeq_core.tax_catalog_approvals (tenant_id, catalog_id);

ALTER TABLE exeq_core.tax_catalog_approvals ENABLE ROW LEVEL SECURITY;

CREATE POLICY tax_catalog_approvals_tenant ON exeq_core.tax_catalog_approvals
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid);

GRANT SELECT, INSERT ON exeq_core.tax_catalog_approvals TO exeq_app;
