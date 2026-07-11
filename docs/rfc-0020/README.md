# [RFC-0020] Pacote de Resposta — Evolução Domínio Fiscal 2026–2032

**Repositório:** `exeq-nfse-core`  
**Status do pacote:** **Aprovado PO** — Sprint 0–3 + Marco 2028–2031 aceitos (Ricardo, 21/Jun/2026)  
**Data:** Junho/2026  
**Responsável:** Fábrica de Software (sob validação Engenharia Exeq)

---

## Declaração de conformidade

Este diretório consolida os entregáveis exigidos pela RFC-0020. Nenhuma implementação nos módulos `apps/api`, `apps/admin` e `packages/shared` referente a IBS/CBS, split payment ou novo motor fiscal será mergeada sem:

1. Aprovação explícita deste pacote pela Engenharia Exeq  
2. ADRs assinados para cada decisão estrutural  
3. Checklist abaixo com status **Aprovado**

---

## Checklist de entregáveis (20 itens)

| # | Entregável | Documento | Status |
|---|------------|-----------|--------|
| 1 | GAP Analysis | [01-GAP-ANALYSIS.md](./01-GAP-ANALYSIS.md) | **Rascunho para revisão** |
| 2 | ADRs | [adr/](./adr/) | **Rascunho** (001–003) |
| 3 | Impact Assessment (APIs) | [03-IMPACT-ASSESSMENT-API.md](./03-IMPACT-ASSESSMENT-API.md) | **Rascunho** |
| 4 | C4 Model (L1–L3) | [04-C4-MODEL.md](./04-C4-MODEL.md) | **Rascunho** |
| 5 | Event Storming | [05-EVENT-STORMING.md](./05-EVENT-STORMING.md) | **Rascunho** |
| 6 | Roadmap 2026–2032 | [06-ROADMAP-2026-2032.md](./06-ROADMAP-2026-2032.md) | **Rascunho** |
| 7 | DER futuro | [07-DER-FUTURO.md](./07-DER-FUTURO.md) | **Rascunho** |
| 8 | Coexistência Legacy × Novo motor | [adr/002-coexistence-strategy.md](./adr/002-coexistence-strategy.md) | **Proposto** |
| 9 | Migração de dados | [09-DATA-MIGRATION-PLAN.md](./09-DATA-MIGRATION-PLAN.md) | **Rascunho** |
| 10 | Rollout por Feature Flags | [10-FEATURE-FLAGS-PLAN.md](./10-FEATURE-FLAGS-PLAN.md) | **Rascunho** |
| 11 | Observabilidade | [11-OBSERVABILITY-PLAN.md](./11-OBSERVABILITY-PLAN.md) | **Rascunho** |
| 12 | Provider Abstraction | [12-PROVIDER-ABSTRACTION.md](./12-PROVIDER-ABSTRACTION.md) | **Rascunho** |
| 13 | Portal do Contador | [13-ACCOUNTANT-PORTAL.md](./13-ACCOUNTANT-PORTAL.md) | **Rascunho** |
| 14 | Canais (WhatsApp) | [14-CHANNEL-PREDICTIVE-VALIDATION.md](./14-CHANNEL-PREDICTIVE-VALIDATION.md) | **Rascunho** |
| 15 | Regressão ISS legado | [15-LEGACY-ISS-REGRESSION.md](./15-LEGACY-ISS-REGRESSION.md) | **Rascunho** |
| 16 | Rollback de infraestrutura | [16-INFRA-ROLLBACK.md](./16-INFRA-ROLLBACK.md) | **Rascunho** |
| 17 | Auditoria e compliance | [17-AUDIT-COMPLIANCE.md](./17-AUDIT-COMPLIANCE.md) | **Rascunho** |
| 18 | Multi-tenant catálogos | [18-MULTI-TENANT-STRATEGY.md](./18-MULTI-TENANT-STRATEGY.md) | **Rascunho** |
| 19 | Versionamento legislação | [19-LEGISLATION-VERSIONING.md](./19-LEGISLATION-VERSIONING.md) | **Rascunho** |
| 20 | Convivência ISS × IBS/CBS | [20-HYBRID-TAX-SCENARIOS.md](./20-HYBRID-TAX-SCENARIOS.md) | **Rascunho** |

> **Nota:** Todos os 20 itens possuem documento. Status **Aprovado** depende de revisão formal Engenharia Exeq + workshop Event Storming (#5).

---

## Síntese executiva (estado atual do repositório)

| Pilar RFC | Cobertura atual | Gap principal |
|-----------|-----------------|---------------|
| P1 — Tax Catalog | **~85%** | Rollback formal + publish_history; falta estado `review` |
| P2 — Fiscal Profile | **~50%** | Perfil existe; falta multi-CNAE, benefícios, vínculo N perfis/tenant |
| P3 — Tax Snapshot | **~40%** | Snapshot embutido em `nf_issue.resolved_params`; sem tabela imutável P0 |
| P4 — Provider Domain | **~80%** | `validate()` + `preview()` implementados; falta registro plugável dinâmico |
| P5 — Observabilidade | **~25%** | Pino + eventos fiscais (`TaxRuleResolved`); sem OTel completo |
| P6 — Layouts externos | **~30%** | Análise IBS/CBS baseline — [21-LAYOUTS-IBS-CBS-ANALYSIS.md](./21-LAYOUTS-IBS-CBS-ANALYSIS.md) |
| P7 — Eventos assíncronos | **~90%** | Event bus + apuração async; billing real pendente |
| P8 — Feature Flags | **~80%** | Flags por tenant + API admin; rollback staging |

**Conclusão:** O core atual é uma **plataforma NFS-e municipal legada (ISS)** madura para piloto SP. O **domínio IBS/CBS da Reforma Tributária ainda não existe** no código — conforme exigido pela RFC, deve nascer isolado (ADR-001).

---

## Mapa de dependências entre entregáveis

```
07-DER-FUTURO ──► 09-DATA-MIGRATION ──► Sprint 0 (migration 0019)
adr/001,002,003 ──► 20-HYBRID-TAX-SCENARIOS
19-LEGISLATION ──► 20-HYBRID-TAX-SCENARIOS
10-FEATURE-FLAGS ──► 16-INFRA-ROLLBACK
13-ACCOUNTANT ──► 17-AUDIT-COMPLIANCE
05-EVENT-STORMING ──► 11-OBSERVABILITY
04-C4-MODEL ──► (visão arquitetural consolidada)
```

---

## Próximos passos (pós-Sprint 3)

1. **Homolog contador:** login `contador@piloto.local` / `changeme` → `/accountant`
2. **Backfill snapshots:** `npm run backfill:snapshots` (issues `authorized` últimos 90 dias)
3. **Workshop Event Storming** — validar [05-EVENT-STORMING.md](./05-EVENT-STORMING.md) com PO + contador

---

## Sprint 0 — entregue (código)

| Item | Implementação |
|------|---------------|
| Migration `0019` | `apps/api/src/db/migrations/0019_fiscal_domain_foundation.sql` |
| `tax_snapshot` P0 | `apps/api/src/modules/fiscal/tax-snapshot.service.ts` |
| Dual-write emissão | `emit-nf.use-case.ts` + `nf_issue.tax_snapshot_id` |
| Feature flags tenant | `feature-flags.service.ts` + rotas `/v1/fiscal/feature-flags` |
| Publish history | `catalog.service.ts` + `GET .../publish-history` |
| Telemetria fiscal | `apps/api/src/observability/fiscal-telemetry.ts` |
| Testes | `npm run test:fiscal-sprint0` |

**Deploy local:** `npm run db:migrate -w @exeq/api` → reiniciar API + worker.

---

## Sprint 1 — entregue (código)

| Item | Implementação |
|------|---------------|
| `INfseProvider.validate()` + `preview()` | `nfse-provider.validation.ts` + providers |
| `POST /v1/fiscal/preview` | `fiscal-preview.routes.ts` (flag `FEATURE_PREVIEW_TAX`) |
| Breakdown tributário | `fiscal-preview.service.ts` |
| Análise layouts IBS/CBS | [21-LAYOUTS-IBS-CBS-ANALYSIS.md](./21-LAYOUTS-IBS-CBS-ANALYSIS.md) |
| Testes | `npm run test:fiscal-sprint1` |

**Ativar preview por tenant:**

```powershell
# Admin API
PATCH /v1/fiscal/feature-flags/FEATURE_PREVIEW_TAX
{ "enabled": true }
```

**Homolog/dev bypass:** `FISCAL_PREVIEW_FORCE_ENABLED=true`

---

## Sprint 3 — entregue (código)

| Item | Implementação |
|------|---------------|
| `tax_catalog_approvals` | migration `0021` + `catalog-approval.service.ts` |
| API portal contador | `catalog-review.routes.ts` (pending-review, diff, approvals) |
| RBAC contador | `CATALOG_REVIEW_ROLES`, `CATALOG_SIGN_ROLES` em `rbac.ts` |
| WhatsApp preview tributário | `channel-fiscal-preview.service.ts` + `channel-tax-preview.ts` |
| Admin SPA contador | `/accountant`, `/accountant/catalogs/:id` |
| Testes unitários | `npm run test:fiscal-sprint3` |

**Ativar portal contador:**

```powershell
PATCH /v1/fiscal/feature-flags/FEATURE_ACCOUNTANT_PORTAL  { "enabled": true }
PATCH /v1/fiscal/feature-flags/FEATURE_PREVIEW_TAX           { "enabled": true }
```

**Homolog contador (seed):** `contador@piloto.local` / `changeme` → Admin `/accountant`

**Backfill snapshots históricos:**

```powershell
npm run backfill:snapshots:dry-run   # simula
npm run backfill:snapshots           # aplica (authorized, 90 dias, piloto-sp)
npm run backfill:snapshots -- --days=180 --tenant=piloto-sp
```

**Testes:**

```powershell
npm run test:fiscal-sprint3              # unitários (8)
npm run test:fiscal-sprint3:integration    # E2E API (requer Postgres)
```

---

## Sprint 2 — entregue (código)

| Item | Implementação |
|------|---------------|
| Pacote `@exeq/fiscal-engine` | `packages/fiscal-engine/` — motor IBS/CBS sandbox isolado |
| `TransitionStrategy` | `orchestrator.ts` — ISS legado + IBS/CBS behind flags |
| `legislation_versions` + rates | migration `0020_legislation_transition_rates.sql` |
| Adapter API | `fiscal-engine.adapter.ts` + `legislation.service.ts` |
| Snapshot híbrido | `tax-snapshot.service.ts` persiste IBS/CBS em `resolved_taxes` |
| Testes unitários | `npm run test:fiscal-sprint2` (13 tests, sem DB) |
| Testes integração | `npm run test:fiscal-sprint2:integration` (requer Postgres) |

**Ativar motor híbrido por tenant (competência >= 2027):**

```powershell
PATCH /v1/fiscal/feature-flags/FEATURE_TRANSITION_MODE  { "enabled": true }
PATCH /v1/fiscal/feature-flags/FEATURE_IBS              { "enabled": true }
PATCH /v1/fiscal/feature-flags/FEATURE_CBS              { "enabled": true }
```

## Marco 2028 — entregue (código)

| Item | Implementação |
|------|---------------|
| Event bus v1 | `fiscal-event-bus.ts` — Redis Stream `exeq:fiscal:domain-events` |
| `fiscal.nf.authorized` | `fiscal-nf-events.service.ts` + hook em `transitionNfIssue` |
| `fiscal.catalog.published` | `catalog.service.ts` |
| `fiscal.tax.preview_failed` | `fiscal-preview.service.ts` |
| Emissão híbrida piloto | flags `FEATURE_IBS` + `FEATURE_CBS` + snapshot `engine: hybrid` |
| Infra Postgres imediata | `npm run db:infra` → Docker 55432 + `npm run db:setup` |
| Testes | `npm run test:fiscal-2028` + `test:fiscal-p0-extended` (regressão ISS) |

**Ativar event bus:** `FISCAL_EVENT_BUS_ENABLED=true` (default)

---

## Marco 2029 — entregue (código)

| Item | Implementação |
|------|---------------|
| Rollback catálogo | `rollbackCatalog()` + `POST /v1/fiscal/catalogs/:id/rollback` |
| Publish history | action `rolled_back` + audit `catalog_rolled_back` |
| Event bus | `fiscal.catalog.rolled_back` |
| Split payment v1 | migration `0022` + `packages/shared/src/split-payment.ts` |
| Snapshot | `tax-snapshot.service.ts` persiste `split_payment` em emissão híbrida |
| Testes | `npm run test:fiscal-2029` |

**Rollback (admin tenant):**

```powershell
POST /v1/fiscal/catalogs/{catalog_id_superseded}/rollback
{ "reason": "Alíquota incorreta v2" }
```

---

## Marco 2030–2031 — entregue (código)

| Item | Implementação |
|------|---------------|
| Migração tenant híbrido | `tenant-migration.service.ts` + `POST /v1/fiscal/tenants/migrate-hybrid` |
| Histórico migração | `exeq_fiscal.tenant_transition_migrations` |
| Apuração assíncrona | `tax-settlement.service.ts` + fila `fiscal-tax-settlement` |
| Hook pós-autorização | `fiscal-nf-events.service.ts` → sync ou BullMQ |
| Consulta apuração | `GET /v1/fiscal/settlements` |
| Testes | `npm run test:fiscal-2030` |

**Migrar tenant piloto:**

```powershell
POST /v1/fiscal/tenants/migrate-hybrid
{ "competence_from": "2027-01-01", "reason": "Início transição IBS/CBS" }
```

**Homolog apuração sync:** `FISCAL_APURACAO_SYNC_PROCESSING=true`

---

## Aceite PO — Sprint marcos 2028–2031 ✅

**PO:** Ricardo · **Data:** 21/Jun/2026 · **Escopo:** marcos 2028, 2029, 2030–2031 entregues e aprovados neste desenvolvimento.

| Marco | Comando de validação |
|-------|---------------------|
| 2028 | `npm run test:fiscal-2028` |
| 2029 | `npm run test:fiscal-2029` |
| 2030–2031 | `npm run test:fiscal-2030` |
| Regressão ISS (gate) | `npm run test:fiscal-p0-extended` |
| **Consolidado** | `npm run test:fiscal-marcos` |

Migrations aplicáveis: `0019`–`0023`. Infra: `npm run db:infra && npm run db:setup`.

**Fora desta sprint (2032):** sunset `iss_legacy` — aguarda nova autorização PO.

---

## Referências internas existentes

- [BETHA_PROVIDER_ARCHITECTURE.md](../BETHA_PROVIDER_ARCHITECTURE.md) — base Provider Domain (pré-RFC)  
- [RUNBOOK_MUNICIPAL_EMISSION_RULES.md](../runbooks/RUNBOOK_MUNICIPAL_EMISSION_RULES.md) — regras CNC/E0120  
- `packages/shared/src/publish-governance.ts` — gates de publicação de catálogo  
- `apps/api/src/db/migrations/0001_init.sql` — schema fiscal legado
