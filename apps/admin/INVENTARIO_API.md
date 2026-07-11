# Inventário API — Admin Panel (`apps/admin`)

> **Gerado:** 2026-06-23 · **Fase 0** do prompt de refatoração front-end  
> **Fonte:** `apps/api/src/modules/**/*.routes.ts`, `apps/api/src/app.ts`, `packages/shared/src/`  
> **Nota:** Rotas ficam em `modules/**`, não em `apps/api/src/routes/` (placeholder do README legado).

---

## 1. Estado atual do admin vs. alvo

| Aspecto | Hoje (`apps/admin`) | Alvo (prompt refatoração) |
|---------|---------------------|---------------------------|
| HTTP | `fetch` em `src/api/client.ts` | Axios + interceptors |
| Estilo | `styles.css` + `@exeq/ui-tokens` | Tailwind v3 + Radix + tokens.css |
| Formulários | HTML nativo | React Hook Form + Zod (`@exeq/shared`) |
| Auth | `sessionStorage` token em `lib/auth.ts` | Zustand + sessionStorage |
| Emissão NFS-e | **Somente listagem/detalhe** (`/issues`) | Wizard 4 steps + `useNFSeEmission` |
| Master data | Página única `/master-data` | Páginas separadas providers/customers/services |
| Perfis fiscais | Sem tela dedicada | `fiscal/ProfilesPage.tsx` (a criar) |
| Portal contador | Páginas existem, **rotas ausentes** em `App.tsx` | Registrar `/accountant/*` |

---

## 2. Tabela de endpoints (82 rotas)

**Legenda Auth:** `Público` · `JWT` · `WRITE` (`tenant_admin` \| `operator`) · `EMIT` (+ `accountant`) · `ADMIN` (`tenant_admin`) · `REVIEW` (+ `accountant`) · `Channel` (headers `x-tenant-slug` + `x-channel-token`) · `Webhook` (assinatura)

### 2.1 Health e autenticação

| Endpoint | Método | Auth | Request (Zod) | Response | Tela admin |
|----------|--------|------|---------------|----------|------------|
| `/health` | GET | Público | — | `{ status, service, phase, nfse_routing_policy, gateway, focus, atibaia_routing, nf_sync_processing, betha }` | Dashboard (indireto) |
| `/v1/auth/login` | POST | Rate limit | `loginRequestSchema`: `{ email, password }` | `{ access_token, token_type, tenant_id, user: { id, email, name, roles } }` | `LoginPage` |

### 2.2 Tributação e preview

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/tax/resolve` | POST | JWT | `taxResolveRequestSchema` | `taxResolveResponseSchema` | Wizard Step 3 (a criar) |
| `/v1/fiscal/preview` | POST | EMIT | `fiscalPreviewRequestSchema` (= emit sem idempotency) | `fiscalPreviewResponseSchema` | Wizard Step 4 / preview pré-emissão (a criar) |

### 2.3 Master data

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/providers` | GET | JWT | — | `{ items: Provider[] }` | `MasterDataPage` → `ProvidersPage` (a criar) |
| `/v1/providers` | POST | WRITE | `createProviderSchema` | Provider (201) | idem |
| `/v1/providers/:id` | GET | JWT | — | Provider | idem |
| `/v1/providers/:id` | PATCH | WRITE | `updateProviderSchema` | Provider | idem |
| `/v1/customers` | GET | JWT | — | `{ items: Customer[] }` | `MasterDataPage` → `CustomersPage` (a criar) |
| `/v1/customers` | POST | WRITE | `createCustomerSchema` | Customer (201) | idem |
| `/v1/customers/:id` | GET | JWT | — | Customer | idem |
| `/v1/customers/:id` | PATCH | WRITE | `updateCustomerSchema` | Customer | idem |
| `/v1/services` | GET | JWT | — | `{ items: Service[] }` | `MasterDataPage` → `ServicesPage` (a criar) |
| `/v1/services` | POST | WRITE | `createServiceCatalogItemSchema` | Service (201) | idem |
| `/v1/services/:id` | GET | JWT | — | Service | idem |
| `/v1/services/:id` | PATCH | WRITE | `updateServiceCatalogItemSchema` | Service | idem |

### 2.4 Catálogo fiscal

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/fiscal/profiles` | GET | JWT | — | `{ items }` | `ProfilesPage` (a criar) |
| `/v1/fiscal/profiles` | POST | WRITE | `createFiscalProfileSchema` | Profile (201) | idem |
| `/v1/fiscal/profiles/:id` | GET | JWT | — | Profile | idem |
| `/v1/fiscal/profiles/:id` | PATCH | WRITE | `updateFiscalProfileSchema` | Profile | idem |
| `/v1/fiscal/catalogs` | GET | JWT | — | `{ items }` | `CatalogsPage` |
| `/v1/fiscal/catalogs` | POST | WRITE | — | Draft catalog (201) | `CatalogsPage` |
| `/v1/fiscal/catalogs/:id` | GET | JWT | — | Catalog | `CatalogDetailPage` |
| `/v1/fiscal/catalogs/:id/publish` | POST | ADMIN | — | Catalog publicado | `CatalogDetailPage` |
| `/v1/fiscal/catalogs/:id/rules` | GET | JWT | — | `{ items: TaxRule[] }` | `CatalogDetailPage` |
| `/v1/fiscal/catalogs/:id/rules` | POST | WRITE | `createMunicipalTaxRuleSchema` | Rule (201) | idem |
| `/v1/fiscal/catalogs/:catalogId/rules/:ruleId` | PATCH | WRITE | `updateMunicipalTaxRuleSchema` | Rule | idem |
| `/v1/fiscal/catalogs/:catalogId/rules/:ruleId` | DELETE | WRITE | — | Rule deletada | idem |
| `/v1/fiscal/catalogs/:id/publish-checklist` | GET | JWT | — | `{ checklist }` | `CatalogDetailPage` |
| `/v1/fiscal/catalogs/:id/publish-checklist` | PATCH | WRITE | `publishChecklistPatchSchema` | Checklist | idem |
| `/v1/fiscal/catalogs/:id/rules/import` | POST | WRITE | CSV text / `{ csv }` | Import result | `CatalogDetailPage` |

### 2.5 Regras municipais globais (CNC)

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/fiscal/municipal-rules` | GET | JWT | — | `{ items }` | Ops / config avançada (a criar) |
| `/v1/fiscal/municipal-rules/:ibge` | GET | JWT | `ibge` (7 dígitos) | Municipal rules | idem |
| `/v1/fiscal/municipal-rules/:ibge` | PUT | ADMIN | `upsertMunicipalEmissionRulesSchema` | Rules | idem |

### 2.6 Portal contador (RFC catalog review)

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/fiscal/catalogs/pending-review` | GET | REVIEW | — | `{ items }` | `AccountantPortalPage` (**rota pendente**) |
| `/v1/fiscal/catalogs/:id/diff` | GET | REVIEW | — | Diff summary | `AccountantCatalogReviewPage` |
| `/v1/fiscal/catalogs/:id/approvals` | GET | REVIEW | — | `{ approvals, checklist }` | idem |
| `/v1/fiscal/catalogs/:id/approvals` | POST | REVIEW | `{ gate_id, comment? }` | Approval (201) | idem |
| `/v1/fiscal/catalogs/:id/approvals/:gateId` | DELETE | ADMIN | — | 204 | idem |

> Requer feature flag `FEATURE_ACCOUNTANT_PORTAL`.

### 2.7 Feature flags, backfill, transição 2030

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/fiscal/feature-flags` | GET | JWT | — | `{ items, global_disable }` | Config fiscal (a criar) |
| `/v1/fiscal/feature-flags/:key` | PATCH | ADMIN | `{ enabled, rollout_config? }` | Flag row | idem |
| `/v1/fiscal/admin/backfill-snapshots` | POST | ADMIN | `{ days?, limit?, dry_run? }` | Backfill summary | `BackfillSnapshotsPage` |
| `/v1/fiscal/tenants/migrate-hybrid` | POST | ADMIN | `hybridTenantMigrationRequestSchema` | Migration (201) | Admin avançado (a criar) |
| `/v1/fiscal/tenants/migrations` | GET | JWT | — | `{ items, latest }` | idem |
| `/v1/fiscal/tenants/migrations/latest` | GET | JWT | — | Migration \| 404 | idem |
| `/v1/fiscal/settlements` | GET | JWT | query competência/status | `{ items }` | idem |
| `/v1/fiscal/settlements/by-issue/:issueId` | GET | JWT | — | Settlement | `IssueDetailPage` (a enriquecer) |

### 2.8 Emissão NFS-e

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/nf/issues` | POST | EMIT | `emitNfseRequestSchema` | `{ issue_id, status, correlation_id }` (202) | **`NFSeNewPage` wizard (a criar)** |
| `/v1/nf/issues/stats` | GET | JWT | — | `nfIssueStatsSchema` | `DashboardPage`, `IssuesPage` |
| `/v1/nf/issues` | GET | JWT | `listNfIssuesQuerySchema` | `{ items, next_cursor }` | `IssuesPage` |
| `/v1/nf/issues/export` | GET | JWT | query | CSV | `IssuesPage` |
| `/v1/nf/issues/:id` | GET | JWT | — | `nfIssueDetailSchema` | `IssueDetailPage` |
| `/v1/nf/issues/:id/events/export` | GET | JWT | — | CSV eventos | `IssueDetailPage` |
| `/v1/nf/issues/:id/cancel` | POST | WRITE | `{ justificativa }` (15–500) | Cancel result | `IssueDetailPage` |
| `/v1/nf/issues/:id/reprocess` | POST | WRITE | — | Reprocess | `IssueDetailPage` |
| `/v1/nf/issues/:id/artifacts/sync` | POST | JWT | — | `{ stored, skipped }` | `IssueDetailPage` (a criar) |
| `/v1/nf/issues/:id/artifacts/:kind/download` | GET | JWT | `kind`: pdf \| xml | Binary | `IssueDetailPage` (a criar) |

### 2.9 Cobrança e webhooks

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/charges/stats` | GET | JWT | — | Charge stats | `DashboardPage`, `ChargesPage` |
| `/v1/charges` | GET | JWT | `listChargesQuerySchema` | `{ items, next_cursor }` | `ChargesPage` |
| `/v1/charges/export` | GET | JWT | query | CSV | `ChargesPage` |
| `/v1/charges` | POST | WRITE | `createChargeSchema` | Charge (201) | `ChargesPage` / detalhe issue |
| `/v1/charges/:id` | GET | JWT | — | `chargeDetailSchema` | `ChargeDetailPage` |
| `/v1/charges/:id/cancel` | POST | WRITE | — | Cancel | `ChargeDetailPage` |
| `/v1/webhooks/gateway/:tenantSlug` | POST | Webhook | `gatewayWebhookPayloadSchema` | Inbox ack | — (gateway externo) |
| `/v1/webhooks/inbox` | GET | JWT | `listWebhookInboxQuerySchema` | Lista paginada | `WebhooksPage` |
| `/v1/webhooks/inbox/export` | GET | JWT | query | CSV | `WebhooksPage` |
| `/v1/webhooks/inbox/:id` | GET | JWT | — | Inbox detail | `WebhookDetailPage` |
| `/v1/webhooks/inbox/:id/reprocess` | POST | WRITE | — | Reprocess | `WebhookDetailPage` |

### 2.10 Ops e canal WhatsApp

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/ops/summary` | GET | JWT | — | Ops summary | `DashboardPage` |
| `/v1/ops/alerts` | GET | JWT | — | Ops alerts | `DashboardPage` |
| `/v1/ops/channel/sessions` | GET | JWT | — | `{ items }` | `ChannelPage` |
| `/v1/ops/channel/notifications` | GET | JWT | — | `{ items }` | `ChannelPage` |
| `/v1/channel/inbound` | POST | Channel | `channelInboundSchema` | Inbound result | n8n / Evolution (não admin) |
| `/v1/channel/sessions` | POST | Channel | `createChannelSessionSchema` | Session (201) | — |
| `/v1/channel/sessions/:id` | GET/PATCH | Channel | `collectChannelSessionSchema` | Session + draft | — |
| `/v1/channel/sessions/:id/confirm` | POST | Channel | — | Confirm result | — |
| `/v1/channel/notifications/pending` | GET | Channel | `{ limit? }` | `{ items }` | n8n poll |
| `/v1/channel/notifications/:id/ack` | POST | Channel | — | 204 | n8n |

### 2.11 DAS (se `FISCAL_DAS_ENABLED=true`)

| Endpoint | Método | Auth | Request | Response | Tela admin |
|----------|--------|------|---------|----------|------------|
| `/v1/das/guias` | GET | JWT | `listDasGuiasQuerySchema` | `{ guias, next_cursor }` | `DasGuiasPage` |
| `/v1/das/guias/:id` | GET | JWT | — | `{ guia }` | `DasGuiaDetailPage` |
| `/v1/das/emitir` | POST | WRITE | `emitDasGuiaSchema` | `{ guia }` (201) | `DasGuiasPage` |

---

## 3. Tipos TypeScript — importar de `@exeq/shared`

**Regra:** Nunca recriar estes tipos no admin. Importar schema + `z.infer` ou export de tipo.

### 3.1 Autenticação e tributação

| Export | Arquivo | Uso no admin |
|--------|---------|--------------|
| `loginRequestSchema`, `LoginRequest` | `fiscal.ts` | Login form |
| `taxRegimeSchema`, `TaxRegime` | `fiscal.ts` | Provider, perfil, regras |
| `taxResolveRequestSchema`, `TaxResolveRequest` | `fiscal.ts` | Wizard step 3 |
| `taxResolveResponseSchema`, `TaxResolveResponse` | `fiscal.ts` | FiscalSummary |
| `resolvedTaxParamsSchema`, `ResolvedTaxParams` | `fiscal.ts` | Breakdown tributos |

### 3.2 Master data

| Export | Arquivo | Uso |
|--------|---------|-----|
| `addressSchema`, `Address` | `master-data.ts` | Tomador, prestador |
| `createProviderSchema`, `CreateProviderInput` | `master-data.ts` | ProviderForm |
| `updateProviderSchema` | `master-data.ts` | ProviderForm edit |
| `createCustomerSchema`, `CreateCustomerInput` | `master-data.ts` | CustomerForm |
| `updateCustomerSchema` | `master-data.ts` | CustomerForm edit |
| `createServiceCatalogItemSchema` | `master-data.ts` | ServiceSelect |
| `updateServiceCatalogItemSchema` | `master-data.ts` | Service edit |

### 3.3 Catálogo fiscal

| Export | Arquivo | Uso |
|--------|---------|-----|
| `createFiscalProfileSchema` | `fiscal-catalog.ts` | ProfilesPage |
| `updateFiscalProfileSchema` | `fiscal-catalog.ts` | ProfilesPage |
| `createMunicipalTaxRuleSchema` | `fiscal-catalog.ts` | CatalogDetailPage |
| `updateMunicipalTaxRuleSchema` | `fiscal-catalog.ts` | CatalogDetailPage |
| `PublishChecklist`, `DEFAULT_PUBLISH_CHECKLIST` | `publish-governance.ts` | Publish checklist UI |
| `PublishGateId`, `PUBLISH_GATE_LABELS` | `publish-governance.ts` | Portal contador |

### 3.4 Emissão NFS-e

| Export | Arquivo | Uso |
|--------|---------|-----|
| `emitNfseRequestSchema`, `EmitNfseRequest` | `nf-issue.ts` | Wizard submit |
| `emitNfseResponseSchema` | `nf-issue.ts` | useNFSeEmission |
| `nfIssueStatusSchema`, `NfIssueStatus` | `nf-issue.ts` | Badges, state machine |
| `nfIssueDetailSchema`, `NfIssueDetail` | `nf-issue.ts` | IssueDetailPage |
| `nfIssueListItemSchema` | `nf-issue.ts` | NFSeList |
| `listNfIssuesQuerySchema` | `nf-issue.ts` | Filtros listagem |
| `nfIssueStatsSchema` | `nf-issue.ts` | Dashboard |
| `emitTomadorSchema`, `EmitTomador` | `emit-tomador.ts` | Wizard step 1 (override tomador) |
| `emitTomadorAddressSchema` | `emit-tomador.ts` | Endereço tomador |
| `isCompleteTomadorAddress()` | `emit-tomador.ts` | Validação step 1 |

### 3.5 Payload interno e pré-validação

| Export | Arquivo | Uso |
|--------|---------|-----|
| `exeqNfseV1Schema`, `ExeqNfseV1` | `nfse-v1.ts` | Preview, debug XML |
| `prevalidateExeqNfseV1ForFocus()` | `focus-prevalidate.ts` | Validação local wizard |
| `FocusPrevalidateIssue` | `focus-prevalidate.ts` | fiscalErrors map |

### 3.6 Preview fiscal (RFC)

| Export | Arquivo | Uso |
|--------|---------|-----|
| `fiscalPreviewRequestSchema` | `fiscal-preview.ts` | POST /v1/fiscal/preview |
| `fiscalPreviewResponseSchema` | `fiscal-preview.ts` | Step 4 checklist |
| `fiscalPreviewTaxBreakdownSchema` | `fiscal-preview.ts` | FiscalSummary |

### 3.7 Cobrança, DAS, flags

| Export | Arquivo | Uso |
|--------|---------|-----|
| `createChargeSchema`, `CreateChargeRequest` | `billing.ts` | Nova cobrança |
| `chargeDetailSchema`, `ChargeDetail` | `billing.ts` | ChargeDetailPage |
| `chargeStatusSchema` | `billing.ts` | Badges cobrança |
| `listDasGuiasQuerySchema`, `emitDasGuiaSchema` | `das.ts` | DAS pages |
| `GuiaFiscalResponse` | `das.ts` | DAS detail |
| `FISCAL_FEATURE_FLAG_KEYS` | `fiscal-feature-flags.ts` | Feature flags UI |

---

## 4. Campos fiscais reais (NFS-e)

### 4.1 Request de emissão (`emitNfseRequestSchema`)

| Campo | Tipo | Obrigatório | UI Wizard |
|-------|------|-------------|-----------|
| `idempotency_key` | string 8–128 | sim | Gerado no cliente (UUID) |
| `provider_id` | uuid | sim | Select prestador (Step 2 implícito) |
| `customer_id` | uuid | sim | CustomerSearch (Step 1) |
| `service_id` | uuid | sim | ServiceSelect (Step 2) |
| `ibge_code` | string 7 dígitos | sim | Município prestação |
| `competence_date` | `YYYY-MM-DD` | sim | Step 2 |
| `amount_cents` | int > 0 | sim | Step 3 |
| `fiscal_profile_name` | string | não | Perfil fiscal |
| `description` | string 2–2000 | não | Step 2 discriminação |
| `tomador` | `emitTomadorSchema` | não | Step 1 override endereço/doc |

### 4.2 Tomador inline (`emitTomadorSchema`)

| Campo | Tipo | Obrigatório |
|-------|------|-------------|
| `document` | CPF 11 ou CNPJ 14 | parcial |
| `name` | string | parcial |
| `email` | email | não |
| `address.street` | string | sim (se tomador informado) |
| `address.number` | string | sim |
| `address.district` | string | sim |
| `address.zip_code` | 8 dígitos | sim |
| `address.ibge_code` | 7 dígitos | sim |
| `address.complement` | string | não |
| `address.uf` | 2 chars | não |

### 4.3 Payload interno `ExeqNfseV1` (gerado pela API)

**Prestador:** `cnpj`, `razao_social`, `inscricao_municipal?`, `regime_tributario`, `endereco?`

**Tomador:** `documento`, `nome`, `email?`, `endereco?` (CEP × IBGE coerentes — E0240)

**Serviço:** `codigo`, `descricao`, `ibge_prestacao`, `valor_servico_cents`, `competencia`

**Tributação:** `iss_aliquota`, `iss_retido`, `irrf/pis/cofins/csll_aliquota`, `simples_codigo_tributacao?`, `codigo_tributacao_nacional_iss?` (6 dígitos LC116→nacional)

**Municipal:** `regras_municipais` (provider CNC/Focus)

### 4.4 Resposta `/v1/tax/resolve` (`resolved`)

| Campo | Tipo | UI |
|-------|------|-----|
| `iss_rate` | number 0–1 | Alíquota ISS % |
| `iss_retained` | boolean | Toggle retenção |
| `irrf_rate`, `pis_rate`, `cofins_rate`, `csll_rate` | number | Step 3 retenções |
| `simples_codigo_tributacao` | 1 \| 2 \| 3 | Simples Nacional |

### 4.5 Status emissão (`nfIssueStatusSchema`)

`draft` → `pending_tax` → `queued` → `submitting` → `polling` → **`authorized`** | **`rejected`** | **`failed`** | `cancelled`

Máquina de estados do wizard (`useNFSeEmission`) deve mapear API + polling.

### 4.6 Códigos de pré-validação Focus (amostra — mapear em `fiscalErrors.ts`)

| Código | Campo | Mensagem amigável sugerida |
|--------|-------|---------------------------|
| `CNPJ_INVALIDO` | prestador.cnpj | CNPJ do prestador inválido |
| `MUNICIPIO_NAO_HOMOLOGADO` | servico.ibge_prestacao | Município fora do piloto |
| `VALOR_INVALIDO` | servico.valor | Valor deve ser maior que zero |
| `ALIQUOTA_ISS_INVALIDA` | tributacao.iss | Alíquota ISS inválida |
| `SIMPLES_CODIGO_OBRIGATORIO` | simples | Código tributação Simples obrigatório |
| `DOCUMENTO_TOMADOR_INVALIDO` | tomador.documento | CPF/CNPJ tomador inválido |
| `TOMADOR_ENDERECO_INCOMPLETO` | tomador.endereco | Endereço tomador incompleto |
| `E0240` (Focus) | cep × ibge | CEP incompatível com município do tomador |
| `FOCUS_TOKEN_MISSING` | — | Token Focus não configurado |
| `TAX_RULE_NOT_FOUND` | — | Serviço/município sem regra no catálogo |

---

## 5. Variáveis de ambiente — admin

### 5.1 Vite (criar `apps/admin/.env.example`)

| Variável | Obrigatória | Descrição |
|----------|-------------|-----------|
| `VITE_API_BASE_URL` | não (dev) | Base URL API; vazio = proxy Vite `/v1` → `localhost:${PORT}` |
| `VITE_SENTRY_DSN` | prod | DSN Sentry |
| `VITE_ENV` | sim | `development` \| `homolog` \| `production` |
| `VITE_APP_NAME` | não | Título portal (default: Exeq NFS-e) |

### 5.2 Herdadas do monorepo (`.env` raiz — lidas pelo Vite via `loadEnv` em `vite.config.ts`)

| Variável | Relevante admin | Uso |
|----------|-----------------|-----|
| `PORT` | sim | Proxy dev: API target `http://localhost:${PORT}` (default 3000; homolog PO usa 3002 via `.env.local`) |
| `JWT_SECRET` | não | Apenas API |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | doc | Credenciais dev login |
| `FOCUS_MOCK` / `FOCUS_BASE_URL` | indireto | Exibido em `/health` no dashboard |
| `GATEWAY_MOCK` | indireto | Hint sandbox cobranças |
| `FISCAL_DAS_ENABLED` | sim | Ocultar menu DAS se false |
| `NFSE_ROUTING_POLICY` | indireto | Badge focus_only |

### 5.3 Não expor no front-end

`MASTER_KEY`, `FOCUS_TOKEN`, `OPENAI_API_KEY`, `EVOLUTION_API_KEY`, `DATABASE_URL`, `REDIS_URL`, credenciais Betha.

### 5.4 Homolog PO (referência)

| Arquivo | Conteúdo |
|---------|----------|
| `.env.homolog.focus.example` | CNPJ prestador/tomador homolog, `HOMOLOG_SERVICE_CODE`, IBGE Atibaia |
| `.env.homolog.betha.example` | Betha congelado (`NFSE_ROUTING_POLICY=focus_only`) |
| `.env.homolog.gateway.example` | Gateway cobrança HTTP |

---

## 6. Gaps prioritários para refatoração (Fases 1–11)

1. **Wizard emissão** — endpoint `POST /v1/nf/issues` existe; UI não (`NFSeNewPage` ausente).
2. **Atomic design** — estrutura flat (`pages/`, `components/`); migrar para atoms/molecules/organisms.
3. **Tailwind + Radix** — substituir CSS custom + tokens package gradualmente.
4. **Axios + Zustand** — migrar de `fetch` + `lib/auth.ts` plano.
5. **Rotas contador** — registrar `/accountant`, `/accountant/catalogs/:id` em `App.tsx`.
6. **Artefatos NF** — endpoints PDF/XML prontos; UI download em `IssueDetailPage` pendente.
7. **Preview fiscal** — `POST /v1/fiscal/preview` + flag `FEATURE_PREVIEW_TAX`; integrar no wizard step 4.
8. **IndexedDB drafts** — não implementado; crítico para wizard longo.
9. **Sentry / Sonner** — não presentes em `package.json` admin.

---

## 7. Ordem de execução confirmada

```
✅ Fase 0 — Este inventário
⬜ Fase 1 — Design system (tokens.css, tailwind.config.ts)
⬜ Fase 2 — Atomic design + atoms
⬜ Fase 3 — Axios, auth Zustand, TanStack Query config
⬜ Fase 4 — NFSeWizard (4 steps)
⬜ Fase 5 — useNFSeEmission state machine + polling
⬜ Fase 6 — IndexedDB drafts
⬜ Fase 7 — Multi-tenant UI (TenantBadge, queryKey)
⬜ Fase 8–11 — A11y, responsive, Sentry, dark mode
```

---

*Documento vivo — atualizar quando novos módulos forem registrados em `app.ts`.*
