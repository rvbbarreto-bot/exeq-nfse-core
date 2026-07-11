# [RFC-0020] Entregável #10 — Feature Flags (Plano)

**Status:** Rascunho

---

## Flags obrigatórias (RFC §8)

| Chave | Escopo | Default | Efeito |
|-------|--------|---------|--------|
| `FEATURE_IBS` | tenant | `false` | Inclui cálculo IBS no snapshot e payload |
| `FEATURE_CBS` | tenant | `false` | Inclui cálculo CBS |
| `FEATURE_PREVIEW_TAX` | tenant | `false` | Habilita `POST /v1/fiscal/preview` |
| `FEATURE_ACCOUNTANT_PORTAL` | tenant | `false` | UI contador + approvals |
| `FEATURE_TRANSITION_MODE` | tenant | `false` | `TransitionStrategy` híbrida ISS+IBS |

---

## Modelo proposto

**Tabela:** `exeq_core.tenant_feature_flags`

```sql
CREATE TABLE exeq_core.tenant_feature_flags (
  tenant_id UUID NOT NULL REFERENCES exeq_core.tenants(id),
  flag_key VARCHAR(64) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT false,
  rollout_config JSONB NOT NULL DEFAULT '{}',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_by UUID REFERENCES exeq_core.users(id),
  PRIMARY KEY (tenant_id, flag_key)
);
```

**Resolução runtime:**

```typescript
// apps/api/src/modules/fiscal/feature-flags.service.ts (proposto)
async function isEnabled(tenantId: string, flag: FiscalFeatureFlag): Promise<boolean>
```

Cache Redis TTL 60s; invalidação on update.

---

## Rollout gradual

1. **Global kill switch** — env `FISCAL_FLAGS_GLOBAL_DISABLE=true` (emergência)  
2. **Tenant allowlist** — `rollout_config: { "tenants": ["piloto-sp"] }`  
3. **Percentual** — futuro: hash tenant_id mod 100  

---

## Proibições

- Nunca usar env var `FEATURE_*` como substituto permanente  
- Nunca ativar `FEATURE_IBS` sem `tax_snapshot` P0  
- Rollback = `enabled=false` + redeploy **não** necessário  

---

## Migração desde estado atual

| Env atual | Destino flag |
|-----------|--------------|
| `CHANNEL_LLM_FALLBACK_ENABLED` | permanece env (canal, não fiscal) |
| `NFSE_ROUTING_POLICY` | `provider.routing.policy` em tenant settings |
| `FOCUS_MOCK` | permanece env (infra dev) |

---

## Testes

- Unit: flag off → LegacyIssStrategy only  
- Integration: flag on + sandbox → snapshot contém `ibs` key  
- E2E: toggle flag mid-session → próxima emissão usa motor correto  
