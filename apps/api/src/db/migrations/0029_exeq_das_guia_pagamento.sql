-- Merge DAS Fase 2 — pagamentos de guia (domínio fiscal; não confundir com exeq_core.charge)
CREATE TABLE IF NOT EXISTS exeq_das.guia_pagamento (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id        UUID NOT NULL REFERENCES exeq_core.tenants(id),
  guia_fiscal_id   UUID NOT NULL REFERENCES exeq_das.guia_fiscal(id) ON DELETE CASCADE,
  valor_pago       NUMERIC(14, 2) NOT NULL CHECK (valor_pago > 0),
  data_pagamento   DATE NOT NULL,
  meio             TEXT NOT NULL DEFAULT 'manual'
    CHECK (meio IN ('pix', 'boleto', 'manual', 'conciliacao')),
  comprovante_url  TEXT,
  metadata         JSONB NOT NULL DEFAULT '{}',
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_exeq_das_guia_pagamento_guia
  ON exeq_das.guia_pagamento (guia_fiscal_id, created_at DESC);

ALTER TABLE exeq_das.guia_pagamento ENABLE ROW LEVEL SECURITY;
ALTER TABLE exeq_das.guia_pagamento FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS exeq_das_guia_pagamento_tenant_isolation ON exeq_das.guia_pagamento;
CREATE POLICY exeq_das_guia_pagamento_tenant_isolation ON exeq_das.guia_pagamento
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid);

GRANT SELECT, INSERT ON exeq_das.guia_pagamento TO exeq_app;
