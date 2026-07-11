-- RFC-0020 Marco 2030–2031 — migração tenants + apuração assíncrona

CREATE TABLE IF NOT EXISTS exeq_fiscal.tenant_transition_migrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES exeq_core.tenants(id),
  target_engine VARCHAR(32) NOT NULL DEFAULT 'hybrid',
  competence_from DATE NOT NULL,
  flags_enabled JSONB NOT NULL DEFAULT '{}',
  migrated_by UUID REFERENCES exeq_core.users(id),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_tenant_transition_migrations_tenant
  ON exeq_fiscal.tenant_transition_migrations (tenant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS exeq_fiscal.tax_settlement (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES exeq_core.tenants(id),
  nf_issue_id UUID NOT NULL REFERENCES exeq_core.nf_issue(id),
  tax_snapshot_id UUID REFERENCES exeq_fiscal.tax_snapshot(id),
  competence_date DATE NOT NULL,
  engine VARCHAR(32) NOT NULL,
  split_payment JSONB NOT NULL DEFAULT '{}',
  status VARCHAR(32) NOT NULL DEFAULT 'registered',
  source_event VARCHAR(64) NOT NULL DEFAULT 'fiscal.nf.authorized',
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, nf_issue_id)
);

CREATE INDEX IF NOT EXISTS idx_tax_settlement_tenant_competence
  ON exeq_fiscal.tax_settlement (tenant_id, competence_date DESC);

ALTER TABLE exeq_fiscal.tenant_transition_migrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE exeq_fiscal.tenant_transition_migrations FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_transition_migrations_isolation ON exeq_fiscal.tenant_transition_migrations;
CREATE POLICY tenant_transition_migrations_isolation ON exeq_fiscal.tenant_transition_migrations
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

ALTER TABLE exeq_fiscal.tax_settlement ENABLE ROW LEVEL SECURITY;
ALTER TABLE exeq_fiscal.tax_settlement FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tax_settlement_tenant_isolation ON exeq_fiscal.tax_settlement;
CREATE POLICY tax_settlement_tenant_isolation ON exeq_fiscal.tax_settlement
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);

GRANT SELECT, INSERT ON exeq_fiscal.tenant_transition_migrations TO exeq_app;
GRANT SELECT, INSERT ON exeq_fiscal.tax_settlement TO exeq_app;
