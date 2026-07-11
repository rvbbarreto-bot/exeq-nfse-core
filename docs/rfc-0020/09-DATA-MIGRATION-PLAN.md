# [RFC-0020] Entregável #9 — Plano de Migração de Dados

**Status:** Rascunho para revisão  
**Princípio:** zero downtime; enriquecimento aditivo; rollback por feature flag  
**Baseline schema:** migrations `0001`–`0018` (`exeq_core`)

---

## 1. Objetivos

1. Enriquecer tenants existentes com dados exigidos pelo domínio fiscal 2026+ **sem quebrar emissão ISS atual**
2. Introduzir schema `exeq_fiscal` e tabelas P0 (`tax_snapshot`, `tenant_feature_flags`) de forma aditiva
3. Migrar dados de tomadores/clientes do canal para master data completo
4. Preservar hashes golden P0 (`apps/api/fixtures/fiscal-p0/`)

---

## 2. Inventário de dados existentes

| Entidade | Tabela | Volume estimado (piloto) | Qualidade |
|----------|--------|--------------------------|-----------|
| Tenants | `tenants` | 1–5 | OK |
| Perfis fiscais | `fiscal_profiles` | 1/tenant | Parcial (sem CNAE) |
| Catálogo | `tax_rule_catalogs` + `municipal_tax_rules` | 1 published/tenant | OK |
| Tomadores | `customers` | Variável | Gap endereço IBGE |
| Emissões | `nf_issue` | Histórico piloto | `resolved_params` JSONB |
| Contatos canal | `channel_contacts` | Por telefone | Draft parcial |
| Credenciais | `secret_vault` | Focus token | OK |

---

## 3. Fases de migração

### Fase 0 — Pré-requisitos (sem migration destrutiva)

**Janela:** imediata  
**Downtime:** nenhum

| Ação | Script / comando | Rollback |
|------|------------------|----------|
| Validar tomador homolog IBGE+CEP | `npm run homolog:focus:ensure-data` | Re-seed manual |
| Backup PG | `pg_dump exeq_core` | Restore snapshot |
| Inventário tenants | SQL count por tabela | — |

### Fase 1 — Schema foundation (`0019_fiscal_domain_foundation.sql`)

**Janela:** maintenance window 15 min (ou online DDL)  
**Downtime:** zero (CREATE TABLE only)

```sql
-- Proposta: apenas CREATE, sem ALTER em tabelas legadas
CREATE SCHEMA IF NOT EXISTS exeq_fiscal;

CREATE TABLE exeq_fiscal.tax_snapshot (...);          -- vazio
CREATE TABLE exeq_core.tenant_feature_flags (...);    -- vazio
CREATE TABLE exeq_fiscal.legislation_versions (...);  -- seed LC214
CREATE TABLE exeq_core.tax_catalog_publish_history (...);
```

| Passo | Descrição | Validação |
|-------|-----------|-----------|
| 1.1 | Aplicar migration | `npm run migrate` |
| 1.2 | Seed `legislation_versions` LC 214 sandbox | Count = 1 |
| 1.3 | Seed flags default `false` para todos tenants | Query flags |
| 1.4 | Smoke test emissão ISS | `npm run test:fiscal-p0-extended` |

**Rollback:** DROP SCHEMA `exeq_fiscal` CASCADE; DROP TABLE `tenant_feature_flags` (migration down script).

### Fase 2 — Dual-write tax snapshot

**Janela:** 1 release cycle  
**Downtime:** nenhum

| Passo | Descrição |
|-------|-----------|
| 2.1 | Worker grava `nf_issue.resolved_params` **e** `tax_snapshot` |
| 2.2 | Backfill script: issues `authorized` últimos 90 dias → snapshot |
| 2.3 | Comparar hash `payload_hash` legado vs snapshot |

**Script proposto:** `scripts/backfill-tax-snapshot.mjs`

```javascript
// Pseudocódigo
for (const issue of authorizedIssues) {
  if (issue.resolved_params && !issue.tax_snapshot_id) {
    const snapshotId = await insertTaxSnapshot(fromResolvedParams(issue));
    await updateNfIssueSnapshotId(issue.id, snapshotId); // único UPDATE permitido
  }
}
```

**Rollback:** Desativar dual-write via flag; snapshots permanecem read-only.

### Fase 3 — Enriquecimento tomadores (canal → master data)

**Problema:** canal acumula draft parcial; emissão usa defaults homolog (`Teste Cliente`, CEP errado → E0240).

| Passo | Descrição |
|-------|-----------|
| 3.1 | Job: `channel_contacts` com draft completo → upsert `customers` |
| 3.2 | Validar IBGE × CEP via `ibge-lookup.service.ts` antes de persistir |
| 3.3 | Admin UI: tela merge tomador canal × cadastro |

**Regra:** nunca sobrescrever tomador com dados incompletos (manter existente).

### Fase 4 — Fiscal profile enrichment

| Campo novo | Fonte | Default |
|------------|-------|---------|
| `municipio_origem_ibge` | Prestador cadastrado | IBGE Atibaia piloto |
| `beneficios_fiscais JSONB` | `{}` | vazio |
| `fiscal_profile_activities` | CNAE prestador | 6201-5/00 TI |

Migration: `0020_fiscal_profile_enrichment.sql` (ALTER ADD COLUMN nullable).

### Fase 5 — Catálogo publish history backfill

| Passo | Descrição |
|-------|-----------|
| 5.1 | Para cada `tax_rule_catalogs` com status `published`: INSERT history |
| 5.2 | Gates atuais de `publish_checklist JSONB` → `tax_catalog_approvals` sintético |

---

## 4. Migração multi-tenant (escala)

| Cenário | Estratégia |
|---------|------------|
| Tenant piloto SP | Manual + scripts homolog |
| Novos tenants | Seed automático no onboarding |
| Holding multi-CNAE | Fase 4 + N perfis via admin |
| Catálogo customizado por UF | `municipal_tax_rules` já isolado por RLS |

**RLS:** todas tabelas novas com policy `tenant_id = current_setting('app.tenant_id')`.

---

## 5. Cronograma

| Fase | Sprint | Dependência |
|------|--------|-------------|
| 0 | Atual | — |
| 1 | Sprint 0 Q3/2026 | DER aprovado (#7) |
| 2 | Sprint 0 Q3/2026 | Fase 1 |
| 3 | Sprint 1 Q4/2026 | Canal estável |
| 4 | Sprint 1 Q4/2026 | Fase 1 |
| 5 | Sprint 1 Q4/2026 | Fase 1 |

---

## 6. Critérios de aceite

- [ ] Emissão Atibaia 1.01 pós-migração: hash payload idêntico ao golden file
- [ ] Zero `UPDATE` em `tax_snapshot` após insert (trigger test)
- [ ] Backfill 100% issues authorized sem orphan snapshot
- [ ] Tomador homolog: IBGE `3525102` + CEP `14680000` (sem E0240)
- [ ] Rollback Fase 1 executado em staging < 10 min

---

## 7. Riscos

| Risco | Mitigação |
|-------|-----------|
| DDL lock em produção | `CREATE` online; `ALTER` off-peak |
| Backfill inconsistente | Transaction batch 100 rows + checkpoint |
| Regressão ISS | Gate CI `legacy-iss-guard` (#15) |
| Dados tomador inválidos | Validação Zod antes upsert |

---

## 8. Referências

- [07-DER-FUTURO.md](./07-DER-FUTURO.md)
- [adr/003-tax-snapshot-immutable.md](./adr/003-tax-snapshot-immutable.md)
- `scripts/ensure-homolog-emission-data.mjs`
- `scripts/homolog-tomador-rf.mjs`
