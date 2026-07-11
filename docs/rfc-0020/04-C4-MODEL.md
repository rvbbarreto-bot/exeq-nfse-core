# [RFC-0020] Entregável #4 — C4 Model (L1–L3)

**Status:** Rascunho para revisão Engenharia Exeq  
**Baseline:** `exeq-nfse-core` monorepo (Jun/2026)  
**Escopo:** Estado atual + evolução proposta RFC-0020

---

## Nível 1 — Contexto do Sistema

```mermaid
C4Context
    title Sistema Exeq NFS-e — Contexto (L1)

    Person(cliente, "Cliente / Tomador", "Solicita NFS-e via WhatsApp ou portal")
    Person(contador, "Contador", "Valida catálogo fiscal e regras")
    Person(admin, "Admin Tenant", "Configura prestador, catálogo, usuários")

    System(exeq, "Exeq NFS-e Core", "Plataforma SaaS multi-tenant: cobrança + emissão NFS-e")

    System_Ext(focus, "Focus NFe", "Gateway NFS-e Nacional (DPS)")
    System_Ext(evolution, "Evolution API", "Canal WhatsApp Business")
    System_Ext(n8n, "n8n", "Orquestração webhook canal")
    System_Ext(sefin, "SEFIN Nacional", "Autorização NFS-e")

    Rel(cliente, evolution, "Envia mensagens")
    Rel(evolution, n8n, "Webhook eventos")
    Rel(n8n, exeq, "POST /v1/channel/inbound")
    Rel(admin, exeq, "Admin SPA")
    Rel(contador, exeq, "Portal contador (proposto)")
    Rel(exeq, focus, "Emissão / consulta / cancelamento")
    Rel(focus, sefin, "DPS XML")
```

---

## Nível 2 — Contêineres

```mermaid
C4Container
    title Exeq NFS-e Core — Contêineres (L2)

    Person(user, "Usuário")

    Container_Boundary(exeq, "exeq-nfse-core") {
        Container(admin, "Admin SPA", "React/Vite", "UI operacional")
        Container(api, "Core API", "Fastify/Node", "REST, RBAC, domínio fiscal")
        Container(worker, "Worker", "BullMQ consumer", "Emissão assíncrona, webhooks, debounce flush")
        ContainerDb(pg, "PostgreSQL", "exeq_core schema", "Tenants, catálogo, nf_issue, audit")
        ContainerDb(redis, "Redis", "6382", "Filas BullMQ, debounce canal")
        Container(shared, "@exeq/shared", "TypeScript lib", "Tipos, validação, publish-governance")
    }

    Container_Ext(n8n, "n8n", "Workflow canal")
    Container_Ext(evolution, "Evolution API", "WhatsApp")
    Container_Ext(focus, "Focus NFe API", "Provedor NFS-e")

    Rel(user, admin, "HTTPS")
    Rel(admin, api, "JSON/REST")
    Rel(n8n, api, "Channel inbound")
    Rel(api, pg, "SQL + RLS")
    Rel(api, redis, "Enqueue jobs")
    Rel(worker, redis, "Consume jobs")
    Rel(worker, pg, "Persist issues")
    Rel(worker, focus, "Submit DPS")
    Rel(worker, evolution, "Resposta WhatsApp")
    Rel(api, shared, "Import")
    Rel(worker, shared, "Import")
```

---

## Nível 3 — Componentes (Core API)

### 3.1 Estado atual (domínio ISS legado)

```mermaid
C4Component
    title Core API — Componentes fiscais atuais (L3)

    Container_Boundary(api, "apps/api") {
        Component(auth, "Auth + RBAC", "plugins/rbac.ts", "JWT, roles tenant_admin/operator/accountant")
        Component(catalog, "Catalog Service", "fiscal/catalog.routes.ts", "CRUD catálogo, publish gates")
        Component(taxResolve, "Tax Resolve", "fiscal/tax-resolve.service.ts", "ISS/PIS/COFINS via municipal_tax_rules")
        Component(municipalRules, "Municipal Rules", "fiscal/municipal-rules/", "Emission rules CNC/E0120")
        Component(emit, "Emit NF Use Case", "issuance/emit-nf.use-case.ts", "Orquestra resolução + build payload")
        Component(buildV1, "Build NFSe V1", "issuance/build-nfse-v1.ts", "ExeqNfseV1 canonical")
        Component(nfIssue, "NF Issue Service", "issuance/nf-issue.service.ts", "State machine, audit_log")
        Component(providerFactory, "Provider Factory", "integration/nfse/nfse-provider.factory.ts", "Focus/Betha")
        Component(focusAdapter, "Focus NFSen Adapter", "integration/focus/focus-nfsen.adapter.ts", "DPS XML")
        Component(channel, "Channel Module", "modules/channel/", "Parser, debounce, draft, confirm")
    }

    ContainerDb(pg, "PostgreSQL")
    ContainerDb(redis, "Redis")

    Rel(catalog, pg, "tax_rule_catalogs, municipal_tax_rules")
    Rel(taxResolve, pg, "Resolve rules")
    Rel(emit, taxResolve, "TaxResolveResponse")
    Rel(emit, buildV1, "ExeqNfseV1")
    Rel(emit, nfIssue, "Create issue")
    Rel(nfIssue, providerFactory, "Submit")
    Rel(providerFactory, focusAdapter, "Focus path")
    Rel(channel, emit, "Confirm session → emit")
    Rel(channel, redis, "Debounce buffer")
```

### 3.2 Estado alvo (pós RFC-0020 — Sprint 0+)

```mermaid
C4Component
    title Core API — Componentes propostos (L3 evolução)

    Container_Boundary(api, "apps/api") {
        Component(orchestrator, "FiscalOrchestrator", "fiscal/orchestrator (proposto)", "Strategy selection")
        Component(legacyStrategy, "LegacyIssStrategy", "fiscal/strategies/legacy-iss", "Motor ISS atual")
        Component(transitionStrategy, "TransitionStrategy", "fiscal/strategies/transition", "ISS + IBS parcial")
        Component(fiscal2026, "Fiscal2026Strategy", "packages/fiscal-engine", "Motor IBS/CBS isolado")
        Component(snapshot, "Tax Snapshot Service", "fiscal/tax-snapshot.service", "Append-only P0")
        Component(flags, "Feature Flags", "fiscal/feature-flags.service", "tenant_feature_flags")
        Component(preview, "Fiscal Preview", "fiscal/preview.routes", "POST /v1/fiscal/preview")
        Component(otel, "Fiscal Telemetry", "observability/fiscal-events", "TaxRuleResolved, etc.")
    }

    Container_Boundary(engine, "packages/fiscal-engine (proposto)") {
        Component(catalog2026, "Legislation Catalog", "legislation-resolver", "LC 214, valid_from/to")
        Component(calcIbs, "IBS Calculator", "ibs-calculator", "Alíquotas transição")
        Component(calcCbs, "CBS Calculator", "cbs-calculator", "Alíquotas transição")
    }

    Rel(orchestrator, flags, "Is enabled?")
    Rel(orchestrator, legacyStrategy, "Competência < 2027")
    Rel(orchestrator, transitionStrategy, "FEATURE_TRANSITION_MODE")
    Rel(orchestrator, fiscal2026, "FEATURE_IBS + FEATURE_CBS")
    Rel(orchestrator, snapshot, "Freeze result")
    Rel(fiscal2026, catalog2026, "Resolve rates")
    Rel(preview, orchestrator, "Dry-run")
```

---

## Mapa módulo → contêiner

| Caminho | Responsabilidade | RFC Pilar |
|---------|------------------|-----------|
| `apps/api/src/modules/fiscal/` | Catálogo, resolução ISS | P1, P2 |
| `apps/api/src/modules/issuance/` | Esteira emissão, state machine | P3, P7 |
| `apps/api/src/modules/integration/nfse/` | Provider abstraction | P4 |
| `apps/api/src/modules/channel/` | WhatsApp inbound/outbound | P14 |
| `apps/api/src/modules/billing/` | Cobrança + webhook inbox | — |
| `apps/api/src/modules/platform/` | Auth, vault, tenants | P13, P18 |
| `packages/shared/src/publish-governance.ts` | Gates publicação catálogo | P1 |
| `packages/fiscal-engine/` (proposto) | Motor IBS/CBS isolado | P1, P2, P3 |

---

## Fronteiras de deploy

| Contêiner | Imagem / processo | Porta | Dependências |
|-----------|-------------------|-------|--------------|
| Core API | `npm run dev -w @exeq/api` | 3002 | PG, Redis |
| Worker | `npm run worker -w @exeq/api` | — | PG, Redis, Focus |
| Admin | `npm run dev -w @exeq/admin` | 5173 | Core API |
| Channel stack | `docker-compose.channel.yml` | n8n 5680, Evolution 8082 | Core API |

---

## Decisões de boundary (C4 → ADR)

| Boundary | Decisão | ADR |
|----------|---------|-----|
| ISS legado vs IBS/CBS | Pacotes separados | ADR-001 |
| Snapshot imutável | Serviço dedicado, schema `exeq_fiscal` | ADR-003 |
| Provider externo | Interface `IFiscalProvider` | #12 |
| Canal WhatsApp | Transporte fino n8n; lógica no Core API | #14 |

---

## Próximo passo

Após aprovação L3, gerar diagramas PlantUML exportáveis para wiki corporativa e vincular ao DER ([07-DER-FUTURO.md](./07-DER-FUTURO.md)).
