# [RFC-0020] Entregável #18 — Estratégia Multi-Tenant

**Status:** Rascunho para revisão  
**Baseline:** RLS PostgreSQL + `tenant_id` em todas entidades fiscais  
**Escopo:** isolamento catálogos customizados, regras por município destino, federações

---

## 1. Modelo atual

### 1.1 Isolamento de dados

| Mecanismo | Implementação |
|-----------|---------------|
| Row Level Security | migrations `0001`, `0009` |
| Contexto tenant | `set_config('app.tenant_id', ...)` por request |
| Bypass admin | `app.bypass_rls=true` (migrations/seed only) |
| Role app PG | `exeq_app` sem BYPASSRLS |

**Tabelas com RLS fiscal:**

- `fiscal_profiles`
- `tax_rule_catalogs`
- `municipal_tax_rules`
- `secret_vault`
- `nf_issue`, `audit_log`

### 1.2 Relacionamentos

```
Tenant 1──N FiscalProfile
Tenant 1──N TaxRuleCatalog
FiscalProfile 1──N MunicipalTaxRule (via fiscal_profile_id)
TaxRuleCatalog 1──N MunicipalTaxRule (via catalog_id)
```

**Gap RFC:** Tenant 1──1 Catálogo ativo na prática; resolução usa default `"Perfil Piloto SP"`.

---

## 2. Problemas multi-tenant identificados

| # | Problema | Impacto | RFC ref |
|---|----------|---------|---------|
| 1 | Default profile hardcoded | Tenant novo pode resolver perfil errado | P2 |
| 2 | Catálogo global emission rules | `municipal_emission_rules` sem tenant | P1 |
| 3 | Pilot IBGE em TS | `pilot-municipios.ts` global | P1 |
| 4 | Flags fiscais só env global | Não escala multi-tenant | P8 |
| 5 | Provider credentials por enum | Dificulta N providers/tenant | P4 |
| 6 | Holding multi-CNAE | Um regime por perfil insuficiente | P2 |

---

## 3. Estratégia proposta

### 3.1 Hierarquia tenant

```mermaid
flowchart TB
    T[Tenant]
    T --> FP1[Fiscal Profile: Serviços TI]
    T --> FP2[Fiscal Profile: Treinamentos]
    T --> TC[Tax Rule Catalog vN]
    T --> FF[Feature Flags]
    T --> PR[Provider Registry]

    FP1 --> MR1[Municipal Rules SP]
    FP2 --> MR2[Municipal Rules RJ]
    TC --> MR1
    TC --> MR2
```

### 3.2 Resolução runtime

```
resolveEmissionContext(tenantId, input):
  1. profile = input.fiscal_profile_id ?? tenant.default_fiscal_profile_id
  2. catalog = getActivePublishedCatalog(tenantId)
  3. rule = findRule(catalog, profile, ibge_destino, service_code, competence_date)
  4. flags = getTenantFeatureFlags(tenantId)
  5. provider = resolveProvider(tenantId, ibge_destino)
```

**Mudança:** remover string `"Perfil Piloto SP"` — usar FK `tenants.settings.default_fiscal_profile_id`.

---

## 4. Catálogo customizado por tenant

| Cenário | Modelo |
|---------|--------|
| Tenant usa catálogo Exeq padrão | Seed template + publish |
| Tenant importa CSV próprio | `tax_rule_catalogs` isolado RLS |
| Federação (N municípios) | Regras por `ibge_code` na mesma tabela |
| Franquia (mesmo CNPJ raiz) | Sub-tenants futuro — **fora escopo 2026** |

### 4.1 Template catálogo

**Proposta:** tabela `exeq_core.catalog_templates` (sem RLS — read-only global):

- Template `exeq-sp-piloto-v1` clonado no onboarding tenant
- Clone cria draft; contador valida; admin publica

---

## 5. Regras por município destino

`municipal_tax_rules` já suporta:

- `ibge_code` (destino prestação ou tomador conforme regra)
- `service_code`
- `valid_from` / `valid_to` (parcial — ver #19)

**Index proposto:**

```sql
CREATE INDEX idx_mtr_resolve ON exeq_core.municipal_tax_rules
  (tenant_id, fiscal_profile_id, ibge_code, service_code, valid_from, valid_to)
  WHERE catalog_id IN (SELECT id FROM tax_rule_catalogs WHERE status = 'published');
```

---

## 6. Feature flags por tenant

Ver [10-FEATURE-FLAGS-PLAN.md](./10-FEATURE-FLAGS-PLAN.md).

| Flag | Escopo | Default |
|------|--------|---------|
| `FEATURE_IBS` | tenant | false |
| `FEATURE_TRANSITION_MODE` | tenant | false |
| `FEATURE_ACCOUNTANT_PORTAL` | tenant | false |

**Cache:** Redis key `tenant:{id}:flags` TTL 60s.

---

## 7. Provider multi-tenant

| Aspecto | Atual | Proposto |
|---------|-------|----------|
| Focus token | `secret_vault` por tenant | Mantém |
| Routing | `NFSE_ROUTING_POLICY` global | `tenant.settings.provider_policy` |
| Fallback | Ausente | `provider_registry.priority` chain |

---

## 8. Isolamento canal WhatsApp

| Recurso | Isolamento |
|---------|------------|
| `channel_contacts` | `(tenant_id, phone_e164)` unique |
| Debounce Redis | key `channel:debounce:{tenant}:{phone}` |
| Evolution instance | 1 instância piloto; multi-tenant futuro via instance/tenant map |

---

## 9. Onboarding tenant (fluxo)

```
1. CREATE tenant
2. CLONE catalog template → draft
3. SEED fiscal_profile default + default_fiscal_profile_id
4. SEED feature_flags (all false)
5. SEED provider credentials (Focus homolog)
6. CREATE user tenant_admin + optional accountant
7. Publish catalog (após gates)
```

**Script proposto:** `scripts/onboard-tenant.mjs`

---

## 10. Testes isolamento

| Teste | Descrição |
|-------|-----------|
| RLS cross-tenant | Tenant A não lê regras tenant B |
| Emissão isolada | Issue tenant A não usa catálogo B |
| Flags isoladas | Flag IBS tenant A não afeta B |
| Canal isolado | Draft telefone tenant A ≠ B |

**Existente:** `apps/api/tests/phase9.system.test.ts` (RLS parcial).

---

## 11. Critérios de aceite

- [ ] Zero hardcode profile name em `tax-resolve.service.ts`
- [ ] `tenant_feature_flags` funcional por tenant
- [ ] RLS test cross-tenant automatizado CI
- [ ] Onboarding script cria tenant isolado funcional
- [ ] Documentação admin: catálogo por tenant

---

## 12. Referências

- `apps/api/src/db/migrations/0001_init.sql`, `0009_rls_safe_tenant_setting.sql`
- `apps/api/src/modules/fiscal/tax-resolve.service.ts`
- `packages/shared/src/pilot-municipios.ts`
- [07-DER-FUTURO.md](./07-DER-FUTURO.md)
