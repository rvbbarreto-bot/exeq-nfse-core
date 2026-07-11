# ADR-003 — Tax Snapshot Imutável (Append-Only)

**Status:** Proposto  
**Prioridade:** P0  
**Relacionado:** RFC-0020 Pilar 3

---

## Decisão

Introduzir tabela **`exeq_fiscal.tax_snapshot`** append-only:

- INSERT permitido; UPDATE/DELETE proibidos (trigger + política RLS)
- FK `nf_issue.tax_snapshot_id` (nullable durante migração)
- Hash SHA-256 do payload canonical para auditoria

Campos mínimos:

| Campo | Tipo | Descrição |
|-------|------|-----------|
| `id` | UUID | PK |
| `tenant_id` | UUID | RLS |
| `nf_issue_id` | UUID | FK opcional na criação |
| `catalog_version_id` | UUID | FK catálogo congelado |
| `legislation_version` | VARCHAR | Ex: `LC214-2025-v1` |
| `engine` | VARCHAR | `iss_legacy \| hybrid \| ibs_cbs_v1` |
| `resolved_taxes` | JSONB | ISS, IBS, CBS, CSTs, cClassTrib, bases |
| `municipio_origem_ibge` | CHAR(7) | |
| `municipio_destino_ibge` | CHAR(7) | |
| `future_taxes` | JSONB | Split, cashback, IS (extensível) |
| `payload_hash` | CHAR(64) | |
| `created_at` | TIMESTAMPTZ | |

Migrar gradualmente: dual-write `resolved_params` + `tax_snapshot` por 1 release.

---

## Alternativa rejeitada

Manter apenas `nf_issue.resolved_params JSONB` — **rejeitado** por mutabilidade e insuficiência jurídica P0.
