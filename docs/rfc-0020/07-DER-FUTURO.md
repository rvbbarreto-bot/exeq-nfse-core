# [RFC-0020] Entregável #7 — DER Futuro (Proposta)

**Status:** Rascunho — sujeito a aprovação antes de migration `0019+`

---

## Diagrama entidade-relacionamento (Mermaid)

```mermaid
erDiagram
    tenants ||--o{ fiscal_profiles : has
    tenants ||--o{ tax_rule_catalogs : owns
    tenants ||--o{ tenant_feature_flags : configures

    fiscal_profiles ||--o{ fiscal_profile_activities : contains
    fiscal_profiles ||--o{ municipal_tax_rules : scopes

    tax_rule_catalogs ||--o{ tax_catalog_versions : versions
    tax_rule_catalogs ||--o{ tax_catalog_publish_history : publishes
    tax_rule_catalogs ||--o{ tax_catalog_approvals : approves
    tax_rule_catalogs ||--o{ municipal_tax_rules : contains

    tax_catalog_versions ||--o{ legislation_versions : maps
    legislation_versions ||--o{ tax_rate_entries : defines

    nf_issue ||--o| tax_snapshot : freezes
    tax_snapshot }o--|| tax_catalog_versions : used
    tax_snapshot }o--|| legislation_versions : applied

    nf_issue ||--o{ nf_issue_event : emits
    nf_issue }o--|| fiscal_profiles : via_resolution

    tenants ||--o{ provider_registry : configures
    provider_registry ||--o{ provider_credentials : secures

    tenants {
        uuid id PK
        jsonb settings
        jsonb fiscal_flags
    }

    fiscal_profiles {
        uuid id PK
        uuid tenant_id FK
        text name
        tax_regime regime
        char7 municipio_origem_ibge
        jsonb beneficios_fiscais
    }

    fiscal_profile_activities {
        uuid id PK
        uuid fiscal_profile_id FK
        varchar cnae
        boolean primary
    }

    tax_rule_catalogs {
        uuid id PK
        uuid tenant_id FK
        int version
        catalog_status status
        jsonb publish_checklist
    }

    tax_catalog_publish_history {
        uuid id PK
        uuid catalog_id FK
        timestamptz published_at
        uuid published_by FK
        varchar action
    }

    tax_catalog_approvals {
        uuid id PK
        uuid catalog_id FK
        varchar gate_id
        uuid approver_user_id FK
        timestamptz approved_at
        text signature_ref
    }

    tax_snapshot {
        uuid id PK
        uuid tenant_id FK
        uuid nf_issue_id FK
        uuid catalog_version_id FK
        varchar legislation_version
        varchar engine
        jsonb resolved_taxes
        jsonb future_taxes
        char64 payload_hash
        timestamptz created_at
    }

    tenant_feature_flags {
        uuid tenant_id FK
        varchar flag_key
        boolean enabled
        jsonb rollout_config
    }

    legislation_versions {
        uuid id PK
        varchar code
        date valid_from
        date valid_to
        jsonb metadata
    }
```

---

## Tabelas novas vs existentes

| Tabela | Status |
|--------|--------|
| `tenants`, `fiscal_profiles`, `tax_rule_catalogs`, `municipal_tax_rules` | **Existe** (0001) |
| `nf_issue`, `nf_issue_event` | **Existe** (0006) |
| `tax_catalog_versions` | **Nova** — desacoplar versionamento |
| `tax_catalog_publish_history` | **Nova** |
| `tax_catalog_approvals` | **Nova** — substitui gates booleanos |
| `tax_snapshot` | **Nova P0** |
| `legislation_versions` | **Nova** |
| `tax_rate_entries` | **Nova** — IBS/CBS/IS indexados |
| `tenant_feature_flags` | **Nova** |
| `fiscal_profile_activities` | **Nova** — multi-CNAE |
| `provider_registry` | **Nova** — registro plugável |

---

## Schema propuesto

- **`exeq_core`** — legado ISS (somente leitura após cutover catálogo)  
- **`exeq_fiscal`** — domínio 2026+ (IBS/CBS, snapshots, legislação)

RLS em ambos schemas por `tenant_id`.

---

## Índices críticos

```sql
-- Resolução temporal
CREATE INDEX idx_legislation_valid ON exeq_fiscal.legislation_versions (valid_from, valid_to);

-- Snapshot audit
CREATE UNIQUE INDEX idx_tax_snapshot_issue ON exeq_fiscal.tax_snapshot (nf_issue_id);

-- Flags
CREATE UNIQUE INDEX idx_tenant_flag ON exeq_core.tenant_feature_flags (tenant_id, flag_key);
```

---

## Próximo passo

Aprovação deste DER → migration `0019_fiscal_domain_foundation.sql` (somente tabelas vazias + RLS, sem dados IBS).
