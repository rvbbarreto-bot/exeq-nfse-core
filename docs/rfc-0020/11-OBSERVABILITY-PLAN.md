# [RFC-0020] Entregável #11 — Plano de Observabilidade Fiscal

**Status:** Rascunho para revisão  
**Baseline:** Pino structured logs + `audit_log` PostgreSQL  
**Alvo:** OpenTelemetry + Prometheus + Grafana + Sentry (eventos domínio RFC)

---

## 1. Estado atual

| Capacidade | Implementação | Gap |
|------------|---------------|-----|
| Logs estruturados | Pino (`apps/api/src/config/logger.ts`) | Sem correlation ID fiscal |
| Audit trail | `exeq_core.audit_log` | Genérico, não indexado por domínio |
| Métricas HTTP | Ausente | Sem Prometheus |
| Tracing distribuído | Ausente | Sem `@opentelemetry/*` |
| Alertas | `ops-alerts.service.ts` (parcial) | Sem SLA emissão |
| Eventos domínio RFC | Ausente | 6 eventos obrigatórios pendentes |

---

## 2. Eventos de domínio obrigatórios (RFC Pilar 5)

| Evento | Quando emitir | Atributos mínimos | Destino |
|--------|---------------|-------------------|---------|
| `TaxRuleResolved` | Após `tax-resolve.service.ts` | tenant_id, ibge, service_code, catalog_version, iss_rate | OTel span + metric |
| `TaxRuleNotFound` | 422 sem regra | tenant_id, ibge, service_code | Counter + alerta |
| `CatalogPublished` | Pós-`publishCatalog()` | catalog_id, version, user_id | Audit + metric |
| `CatalogRolledBack` | Rollback catálogo | catalog_id, from_version, to_version | Audit + alerta |
| `TaxPreviewFailed` | Preview endpoint erro | tenant_id, errors[] | Span error |
| `ProviderRejected` | Focus/SEFIN rejeição | provider, error_code, nf_issue_id | Counter + Sentry |

---

## 3. Arquitetura proposta

```mermaid
flowchart LR
    subgraph API["Core API + Worker"]
        FS[Fiscal Services]
        TE[Fiscal Telemetry Module]
    end

    subgraph OTel["OpenTelemetry Collector"]
        EXP[Exporter]
    end

    subgraph Backends
        PROM[Prometheus]
        GRAF[Grafana]
        SENT[Sentry]
        PG[(audit_log)]
    end

    FS --> TE
    TE --> EXP
    EXP --> PROM
    EXP --> SENT
    TE --> PG
    PROM --> GRAF
```

---

## 4. Implementação Sprint 0

### 4.1 Dependências propostas

```json
{
  "@opentelemetry/api": "^1.9.0",
  "@opentelemetry/sdk-node": "^0.52.0",
  "@opentelemetry/auto-instrumentations-node": "^0.48.0",
  "@opentelemetry/exporter-prometheus": "^0.52.0"
}
```

### 4.2 Módulo proposto

**Caminho:** `apps/api/src/observability/fiscal-telemetry.ts`

```typescript
// Interface proposta
export function emitTaxRuleResolved(attrs: TaxRuleResolvedAttrs): void;
export function emitProviderRejected(attrs: ProviderRejectedAttrs): void;
export function startEmissionSpan(nfIssueId: string): Span;
```

### 4.3 Pontos de instrumentação

| Arquivo | Instrumentação |
|---------|----------------|
| `tax-resolve.service.ts` | `TaxRuleResolved` / `TaxRuleNotFound` |
| `catalog.service.ts` (publish) | `CatalogPublished` |
| `process-nf-issue.ts` | Span pai emissão + `ProviderRejected` |
| `focus-nfsen.adapter.ts` | Span HTTP outbound Focus |
| `process-channel-inbound.use-case.ts` | Span canal + debounce metrics |

---

## 5. Métricas Prometheus (chaves)

| Métrica | Tipo | Labels | SLA / alerta |
|---------|------|--------|--------------|
| `exeq_nf_emission_duration_seconds` | Histogram | tenant, provider, status | p95 > 120s |
| `exeq_nf_emission_total` | Counter | tenant, status (authorized/rejected/failed) | — |
| `exeq_tax_rule_not_found_total` | Counter | tenant, ibge | > 5/h tenant |
| `exeq_provider_rejected_total` | Counter | provider, error_code | > 10/h |
| `exeq_catalog_publish_total` | Counter | tenant | — |
| `exeq_channel_debounce_batches` | Counter | tenant | — |
| `exeq_fiscal_preview_failed_total` | Counter | tenant | — |

---

## 6. Dashboards Grafana (propostos)

### 6.1 Dashboard: Emissão NFS-e

| Painel | Query | Objetivo |
|--------|-------|----------|
| Emissões/hora | `rate(exeq_nf_emission_total[1h])` | Volumetria |
| Taxa autorização | `authorized / total` | SLA > 95% |
| Latência p95 | `histogram_quantile(0.95, ...)` | < 2 min piloto |
| Top erros SEFIN | `provider_rejected by error_code` | E0240, E0120 |
| Fila BullMQ | Redis queue depth | Backlog |

### 6.2 Dashboard: Catálogo fiscal

| Painel | Objetivo |
|--------|----------|
| Publicações/dia | Governança |
| TaxRuleNotFound rate | Lacunas catálogo |
| Tenants sem catálogo published | Onboarding |

### 6.3 Dashboard: Canal WhatsApp

| Painel | Objetivo |
|--------|----------|
| Mensagens debounced vs processadas | Debounce eficácia |
| Drafts incompletos | UX |
| Tempo confirmar → authorized | E2E canal |

---

## 7. Alertas (Sentry + Grafana)

| Alerta | Condição | Severidade | Runbook |
|--------|----------|------------|---------|
| Emissão falha spike | `failed rate > 20%` 15 min | P1 | [RUNBOOK_EMISSION_FAILURE](../runbooks/) |
| Provider down | 5xx Focus consecutivos | P0 | Failover mock / pausar fila |
| TaxRuleNotFound burst | > 10 em 1h | P2 | Revisar catálogo tenant |
| Fila backlog | depth > 100 | P2 | Scale worker |
| Catalog publish sem gates | audit anomaly | P1 | Revisão compliance |

---

## 8. Correlation ID

Propagar header `X-Exeq-Trace-Id` (UUID) em:

- API → Worker (job data)
- Worker → Focus HTTP
- Canal inbound → emissão → Evolution outbound

Log Pino: `{ trace_id, tenant_id, nf_issue_id }` em toda linha.

---

## 9. Audit log vs telemetria

| Dado | audit_log (PostgreSQL) | OTel/Prometheus |
|------|------------------------|-----------------|
| Quem publicou catálogo | ✅ permanente | Counter evento |
| Valores imposto calculados | ❌ (vai para tax_snapshot) | ❌ |
| Latência emissão | ❌ | ✅ histogram |
| Erro E0240 detalhe | metadata JSONB | ✅ span attributes |
| Retenção | 7 anos (compliance) | 90 dias métricas |

---

## 10. Rollout

| Fase | Escopo | Flag |
|------|--------|------|
| 0 | Logs com trace_id | env `OTEL_ENABLED=false` default |
| 1 | Prometheus `/metrics` endpoint | staging |
| 2 | Dashboards Grafana | staging + prod |
| 3 | Sentry provider errors | prod |
| 4 | Eventos domínio completos | prod |

---

## 11. Critérios de aceite

- [ ] Span emissão visível Jaeger/Tempo staging
- [ ] Dashboard emissão com p95 latência
- [ ] Alerta ProviderRejected dispara em teste simulado
- [ ] 6 eventos RFC emitidos em homolog E2E
- [ ] Zero PII (CNPJ completo) em labels Prometheus — usar hash

---

## 12. Referências

- `apps/api/src/modules/ops/ops-alerts.service.ts`
- `apps/api/src/db/migrations/0006_nf_issue.sql` (`audit_log`)
- [10-FEATURE-FLAGS-PLAN.md](./10-FEATURE-FLAGS-PLAN.md)
