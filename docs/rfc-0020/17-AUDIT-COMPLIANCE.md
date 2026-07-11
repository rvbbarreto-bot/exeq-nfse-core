# [RFC-0020] Entregável #17 — Auditoria e Compliance

**Status:** Rascunho para revisão  
**Base legal:** EC 132/2023, LC 214/2025, requisitos jurídicos snapshot P0  
**Baseline:** `exeq_core.audit_log` + `publish_checklist` JSONB

---

## 1. Objetivos

1. Rastreabilidade estrita de alterações em alíquotas e catálogo fiscal
2. Prova jurídica do cálculo tributário por NFS-e (`tax_snapshot` imutável)
3. Identificação de quem assinou/aprovou vigências futuras
4. Retenção e imutabilidade conforme exigências fiscais

---

## 2. Estado atual

### 2.1 `audit_log` (migration 0006)

```sql
CREATE TABLE exeq_core.audit_log (
  id BIGSERIAL PRIMARY KEY,
  tenant_id UUID NOT NULL,
  user_id UUID,
  action VARCHAR(128) NOT NULL,
  entity_type VARCHAR(64),
  entity_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

**Uso atual:** emissão NF, ações operacionais (`nf-issue.service.ts`).

**Gaps:**

- Sem trilha dedicada por regra de catálogo
- Sem hash de integridade por registro
- Sem particionamento/retenção formal

### 2.2 Publish governance

Gates em `packages/shared/src/publish-governance.ts`:

- `csv_validated`, `rules_reviewed`, `validado_contador`, `terms_accepted`

**Gap:** booleanos em JSONB — sem `user_id`, timestamp ou assinatura por gate.

---

## 3. Modelo de auditoria proposto

### 3.1 Camadas

| Camada | Tecnologia | Retenção | Imutabilidade |
|--------|------------|----------|---------------|
| Operacional | `audit_log` | 7 anos | INSERT only (policy) |
| Catálogo | `tax_catalog_approvals` + `publish_history` | 7 anos | INSERT only |
| Fiscal P0 | `tax_snapshot` | Permanente | Trigger anti-UPDATE |
| Legislação | `legislation_versions` | Permanente | Versioned append |

### 3.2 Ações auditadas (catálogo)

| action | entity_type | metadata |
|--------|-------------|----------|
| `catalog_import_csv` | tax_rule_catalog | file_hash, row_count |
| `catalog_gate_approved` | tax_catalog_approval | gate_id, signature_ref |
| `catalog_published` | tax_rule_catalog | version, previous_version |
| `catalog_rolled_back` | tax_rule_catalog | from_version, to_version |
| `catalog_rule_changed` | municipal_tax_rule | rule_id, diff |

### 3.3 Ações auditadas (emissão)

| action | entity_type | metadata |
|--------|-------------|----------|
| `nf_issue_created` | nf_issue | snapshot_id, engine |
| `nf_issue_authorized` | nf_issue | sefin_id, payload_hash |
| `nf_issue_rejected` | nf_issue | error_codes[] |
| `tax_preview_requested` | fiscal_preview | input_hash, result_hash |

---

## 4. Assinatura digital contador

Conforme gate `validado_contador`:

```
signature_ref = SHA256(
  user_id | catalog_id | gate_id | checklist_state | approved_at_iso
)
```

| Campo | Obrigatório | Evidência |
|-------|-------------|-----------|
| `approver_user_id` | Sim | FK users |
| `approved_at` | Sim | UTC |
| `signature_ref` | Sim | Hash acima |
| IP / user-agent | Opcional | metadata JSONB |

**Workflow:** ver [13-ACCOUNTANT-PORTAL.md](./13-ACCOUNTANT-PORTAL.md)

---

## 5. Tax snapshot como prova jurídica (P0)

Cada NFS-e autorizada deve ter snapshot contendo:

| Campo | Finalidade auditória |
|-------|---------------------|
| `catalog_version_id` | Qual catálogo estava vigente |
| `legislation_version` | Qual LC/EC aplicada |
| `resolved_taxes` | Valores exatos calculados |
| `payload_hash` | Integridade payload enviado |
| `engine` | Qual motor (`iss_legacy`, `hybrid`, `ibs_cbs_v1`) |
| `created_at` | Momento do congelamento |

**Regra:** snapshot criado **antes** do submit ao provider (ADR-003).

### 5.1 Trigger imutabilidade

```sql
CREATE OR REPLACE FUNCTION exeq_fiscal.deny_tax_snapshot_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'tax_snapshot is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tax_snapshot_immutable
  BEFORE UPDATE OR DELETE ON exeq_fiscal.tax_snapshot
  FOR EACH ROW EXECUTE FUNCTION exeq_fiscal.deny_tax_snapshot_mutation();
```

---

## 6. Vigências futuras (alíquotas)

Alterações com `valid_from` futuro exigem:

1. Registro em `legislation_versions` ou `tax_rate_entries`
2. Aprovação contador se impacta alíquota ISS/IBS
3. Audit log `future_rate_scheduled` com metadata:
   - `valid_from`, `valid_to`, `rate_before`, `rate_after`, `approver_id`

**Proibição:** alterar alíquota vigente in-place sem nova versão catálogo.

---

## 7. LGPD e dados sensíveis

| Dado | Log/audit | Métricas OTel |
|------|-----------|---------------|
| CNPJ completo | metadata criptografado ou truncado | Hash only |
| Token Focus | **Nunca** | — |
| Endereço tomador | snapshot (necessário fiscal) | — |
| Telefone WhatsApp | channel audit | Hash only |

---

## 8. Relatórios compliance

| Relatório | Frequência | Consumidor |
|-----------|------------|------------|
| Catálogo publish audit trail | Por publicação | Contador |
| Emissões sem snapshot | Diário | Ops |
| Gates incompletos > 7 dias | Semanal | Admin |
| Rollback catálogo | Imediato | PO + contador |
| Divergência hash payload | Por issue | QA fiscal |

**Endpoint proposto:** `GET /v1/fiscal/audit/catalog/:id/timeline` (tenant_admin, accountant)

---

## 9. Retenção

| Tabela | Retenção mínima | Arquivamento |
|--------|-----------------|--------------|
| `audit_log` | 7 anos | Partição anual |
| `tax_snapshot` | Permanente | Cold storage após 3 anos |
| `nf_issue` | Permanente | — |
| `tax_catalog_publish_history` | Permanente | — |
| Logs OTel | 90 dias | Agregados Prometheus 1 ano |

---

## 10. Integração observabilidade

Eventos audit críticos também emitem OTel (ver [11-OBSERVABILITY-PLAN.md](./11-OBSERVABILITY-PLAN.md)):

- `CatalogPublished` → audit_log + metric
- `CatalogRolledBack` → audit_log + alerta P1

---

## 11. Critérios de aceite

- [ ] Trigger anti-UPDATE em `tax_snapshot` testado
- [ ] Gate contador gera `signature_ref` + audit_log
- [ ] Timeline catálogo consultável por contador
- [ ] Nenhum token/credencial em audit_log (scan automatizado)
- [ ] Relatório emissões sem snapshot = 0 em prod

---

## 12. Referências

- `apps/api/src/db/migrations/0006_nf_issue.sql`
- `packages/shared/src/publish-governance.ts`
- [adr/003-tax-snapshot-immutable.md](./adr/003-tax-snapshot-immutable.md)
- [13-ACCOUNTANT-PORTAL.md](./13-ACCOUNTANT-PORTAL.md)
