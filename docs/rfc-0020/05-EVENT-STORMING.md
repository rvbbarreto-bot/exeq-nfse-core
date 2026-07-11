# [RFC-0020] Entregável #5 — Event Storming

**Status:** Rascunho (baseado em análise de código + workshop proposto)  
**Workshop recomendado:** 1 sessão (3h) com PO, contador, arquitetura, backend  
**Baseline:** fluxo atual `nf_issue` + canal WhatsApp + catálogo

---

## 1. Objetivo

Mapear eventos de domínio da esteira fiscal atual e da esteira alvo (2026–2032), identificando:

- Comandos (ações do usuário/sistema)
- Eventos (fatos imutáveis)
- Aggregates (entidades raiz)
- Policies (reações automáticas)
- Read models (consultas)

---

## 2. Legenda

| Símbolo | Tipo |
|---------|------|
| `[C]` | Comando |
| `[E]` | Evento de domínio |
| `[P]` | Policy / reação |
| `[A]` | Aggregate |
| `[RM]` | Read model / projeção |
| `[EXT]` | Sistema externo |

---

## 3. Fluxo atual — Emissão NFS-e (ISS legado)

### 3.1 Diagrama de eventos (estado Jun/2026)

```
[C] SolicitarEmissaoNF          (API POST /v1/nf/issues | canal CONFIRMAR)
    │
    ▼
[A] NfIssue (draft)
    │
    ├── [E] NfIssueCreated
    │
    ▼
[P] EnfileirarProcessamento     (BullMQ: nf-issue queue)
    │
    ▼
[C] ProcessarNfIssue            (worker: process-nf-issue.ts)
    │
    ├── [E] TaxRuleResolved     ⚠️ AUSENTE hoje (só log Pino)
    ├── [E] TaxRuleNotFound     ⚠️ AUSENTE (só HTTP 422)
    │
    ▼
[A] TaxResolveResult
    │
    ├── [E] NfPayloadBuilt      (ExeqNfseV1 + payload_hash)
    │
    ▼
[C] SubmeterAoProvider          (INfseProvider.submit)
    │
    ├── [E] ProviderSubmitted
    ├── [E] ProviderRejected    ⚠️ PARCIAL (nf_issue_event metadata)
    │
    ▼
[EXT] Focus NFe → SEFIN Nacional
    │
    ├── [E] NfIssueAuthorized
    ├── [E] NfIssueRejected     (E0240, E0120, etc.)
    │
    ▼
[P] GravarAuditLog              (audit_log INSERT)
[P] NotificarCanal              (Evolution sendText — se origem WhatsApp)
```

### 3.2 State machine `nf_issue` (existente)

| Estado atual | Evento transição | Próximo estado |
|--------------|------------------|----------------|
| `pending` | Processamento iniciado | `processing` |
| `processing` | Provider aceito | `submitted` |
| `submitted` | SEFIN autorizou | `authorized` |
| `submitted` | SEFIN rejeitou | `rejected` |
| `*` | Erro irrecuperável | `failed` |
| `authorized` | Cancelamento | `cancelled` |

**Arquivo:** `apps/api/src/modules/issuance/nf-issue.service.ts`, migration `0006_nf_issue.sql`

---

## 4. Fluxo atual — Catálogo fiscal

```
[C] ImportarCSVRegras
    │
    ▼
[A] TaxRuleCatalog (draft)
    │
    ├── [E] CatalogDraftCreated
    │
[C] AtualizarPublishChecklist   (4 gates: csv_validated, rules_reviewed, validado_contador, terms_accepted)
    │
    ├── [E] PublishGateCompleted
    │
[C] PublicarCatalogo            (POST publish — tenant_admin only)
    │
    ├── [E] CatalogPublished    ⚠️ AUSENTE como evento OTel
    ├── [E] CatalogSuperseded   (catálogo anterior → superseded)
    │
    ▼
[RM] RegrasAtivasPorTenant      (municipal_tax_rules WHERE catalog published)
```

**Gap RFC:** falta `CatalogRolledBack`, `CatalogReviewSubmitted`, histórico append-only.

---

## 5. Fluxo atual — Canal WhatsApp

```
[EXT] Evolution → n8n webhook
    │
[C] ReceberMensagemCanal        (POST /v1/channel/inbound)
    │
    ├── [P] DebounceRedis         (channel-inbound-debounce.service.ts)
    │       ├── [E] MessageBuffered
    │       └── [E] MessageBatchReady
    │
    ▼
[C] ProcessarInbound            (process-channel-inbound.use-case.ts)
    │
    ├── [E] ChannelDraftUpdated
    ├── [E] ChannelDraftIncomplete
    │
[C] ConfirmarSessao             (CONFIRMAR)
    │
    ├── [E] ChannelSessionConfirmed
    │
    ▼
[C] SolicitarEmissaoNF          → join fluxo emissão §3.1
```

---

## 6. Fluxo alvo — Esteira assíncrona RFC-0020 (2027+)

### 6.1 Pipeline proposta

```
[C] EmitirNotaFiscal
    │
    ▼
[A] FiscalOrchestrator
    │
    ├── [P] ResolverFeatureFlags  (tenant_feature_flags)
    ├── [P] SelecionarStrategy    (Legacy | Transition | Fiscal2026)
    │
    ▼
[C] CalcularImpostos
    │
    ├── [E] TaxRuleResolved       ✅ OBRIGATÓRIO OTel
    ├── [E] TaxPreviewCompleted   (se preview)
    │
    ▼
[C] CriarTaxSnapshot            (append-only — ADR-003)
    │
    ├── [E] TaxSnapshotCreated
    │
    ▼
[C] SubmeterProvider
    │
    ├── [E] ProviderSubmitted
    ├── [E] ProviderRejected
    │
    ▼
[E] NfIssueProcessing
    │
    ▼
[EXT] Webhook/Polling SEFIN
    │
    ├── [E] SefinEventReceived
    │
    ▼
[E] NfIssueAuthorized
    │
    ├── [P] MapearApuracao        (2028+ — event bus)
    ├── [P] GatilhoSplitPayment   (2029+ — future_taxes JSONB)
    │
    ▼
[E] ApuracaoRegistrada
[E] SplitPaymentScheduled
```

### 6.2 Event bus proposto (fase 2028)

| Tópico | Produtor | Consumidor |
|--------|----------|------------|
| `fiscal.nf.authorized` | Worker emissão | Apuração, billing, notificações |
| `fiscal.catalog.published` | Catalog service | Cache invalidation, OTel |
| `fiscal.catalog.rolled_back` | Catalog service | Alertas, rollback flags |
| `fiscal.tax.preview_failed` | Preview endpoint | Canal WhatsApp (mensagem amigável) |

**Implementação sugerida:** Redis Streams ou PostgreSQL NOTIFY → evoluir de BullMQ puro.

---

## 7. Aggregates identificados

| Aggregate | Raiz | Eventos chave | Schema |
|-----------|------|---------------|--------|
| `NfIssue` | `nf_issue.id` | Created, Authorized, Rejected, Cancelled | `exeq_core` |
| `TaxRuleCatalog` | `tax_rule_catalogs.id` | DraftCreated, Published, Superseded | `exeq_core` |
| `ChannelSession` | `channel_sessions.id` | DraftUpdated, Confirmed | `exeq_core` |
| `TaxSnapshot` (proposto) | `tax_snapshot.id` | SnapshotCreated | `exeq_fiscal` |
| `LegislationVersion` (proposto) | `legislation_versions.id` | VersionActivated | `exeq_fiscal` |

---

## 8. Hot spots (discussão workshop)

| # | Hot spot | Opções | Recomendação fábrica |
|---|----------|--------|----------------------|
| 1 | Onde congelar snapshot? | Antes ou depois do provider | **Antes** submit (ADR-003) |
| 2 | Preview tributário no canal | Sync API vs fila | Sync `POST /v1/fiscal/preview` (< 2s) |
| 3 | Rollback catálogo | Republicar vs revert | Append-only history + flag `active_version_id` |
| 4 | Event bus vs BullMQ | Migrar tudo vs híbrido | Híbrido: BullMQ jobs + Redis Streams eventos |
| 5 | Split payment | Campo DPS vs processo separado | JSONB `future_taxes` + evento 2029 |

---

## 9. Eventos RFC obrigatórios × implementação

| Evento RFC | Status atual | Ação Sprint 0 |
|------------|--------------|---------------|
| `TaxRuleResolved` | Ausente | Span OTel + log estruturado |
| `TaxRuleNotFound` | Parcial | Métrica counter + alerta |
| `CatalogPublished` | Ausente | Hook pós-`publishCatalog()` |
| `CatalogRolledBack` | Ausente | Sprint 1 (publish history) |
| `TaxPreviewFailed` | Ausente | Sprint 1 (endpoint preview) |
| `ProviderRejected` | Parcial | Normalizar em `nf_issue_event` + OTel |

---

## 10. Agenda workshop (3h)

| Bloco | Duração | Participantes | Output |
|-------|---------|---------------|--------|
| Fluxo emissão atual | 45 min | Backend + PO | Validar §3 |
| Fluxo catálogo + contador | 45 min | Contador + Admin | Gates + approvals |
| Fluxo canal WhatsApp | 30 min | QA + Backend | Preview preditivo |
| Esteira alvo 2027+ | 45 min | Arquitetura + PO | Validar §6 |
| Hot spots + decisões | 15 min | Todos | ADRs complementares |

---

## 11. Referências código

- `apps/api/src/modules/issuance/process-nf-issue.ts`
- `apps/api/src/modules/issuance/nf-issue.service.ts`
- `apps/api/src/modules/fiscal/catalog.routes.ts`
- `apps/api/src/modules/channel/process-channel-inbound.use-case.ts`
- `packages/shared/src/publish-governance.ts`
