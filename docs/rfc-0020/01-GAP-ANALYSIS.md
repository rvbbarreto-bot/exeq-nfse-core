# [RFC-0020] Entregável #1 — GAP Analysis

**Documento:** Confronto entre `exeq-nfse-core` (baseline Jun/2026) e exigências EC 132/2023 + LC 214/2025 + diretriz RFC-0020.

**Baseline analisada:** branch principal, migrations `0001`–`0018`, monorepo `@exeq/api` + `@exeq/shared` + `@exeq/admin`.

---

## 1. Metodologia

1. Inventário de schema PostgreSQL (`exeq_core.*`)  
2. Mapeamento de módulos TypeScript por pilar RFC  
3. Classificação: **Atende**, **Parcial**, **Ausente**, **Conflita**  
4. Risco: **P0** (bloqueia produção/jurídico), **P1** (transição 2026–2027), **P2** (2028+)

---

## 2. Matriz GAP por pilar

### Pilar 1 — Tax Catalog Domain

| Exigência RFC | Estado atual | Evidência no repo | Gap | Risco |
|---------------|--------------|-------------------|-----|-------|
| `tax_catalog_versions` | Parcial | `tax_rule_catalogs.version INT` + `status` enum | Versão é coluna, não entidade imutável | P1 |
| `tax_catalog_publish_history` | Ausente | `publishCatalog()` supersede in-place | Sem histórico append-only de publicações | P0 |
| `tax_catalog_approvals` | Parcial | `publish_checklist JSONB` (4 gates booleanos) | Sem workflow multi-atores, sem carimbo de aprovador | P1 |
| `tax_catalog_audit` | Parcial | `audit_log` genérico | Sem trilha dedicada por regra/catálogo | P1 |
| Máquina Draft→Review→Published→Rollback | Parcial | `draft \| published \| superseded` | Falta estado `review`; rollback = republicar manual | P0 |
| Zero hardcode tributário | Parcial | Regras em `municipal_tax_rules`; porém `municipal_emission_rules` global seedada | Emission rules e pilot IBGE em TS/scripts | P1 |

**Arquivos:** `catalog.service.ts`, `publish-governance.ts`, `0001_init.sql`, `0005_catalog_governance.sql`

---

### Pilar 2 — Multi-Tenant / Fiscal Profile

| Exigência RFC | Estado atual | Evidência | Gap | Risco |
|---------------|--------------|-----------|-----|-------|
| `fiscal_profile` por operação | Parcial | Tabela `fiscal_profiles` (nome, regime, ISS retention) | Sem CNAE, benefícios, município origem | P1 |
| N perfis por tenant | Atende | UNIQUE `(tenant_id, name)` | — | — |
| Tenant 1:N catálogo via perfil | Parcial | Regras ligadas a `fiscal_profile_id` | Resolução usa default `"Perfil Piloto SP"` hardcoded | P1 |
| Holding / multi-regime | Ausente | Um regime por perfil | Sem agregação holding | P2 |

**Arquivos:** `tax-resolve.service.ts`, `0001_init.sql`

---

### Pilar 3 — Tax Snapshot (P0)

| Exigência RFC | Estado atual | Evidência | Gap | Risco |
|---------------|--------------|-----------|-----|-------|
| Registro imutável por NF | Parcial | `nf_issue.resolved_params JSONB`, `internal_payload JSONB`, `payload_hash` | Não é entidade dedicada; mutável via UPDATE de issue | **P0** |
| Versão catálogo congelada | Parcial | `catalog_version` em metadata de evento | Não FK imutável; snapshot não separado | **P0** |
| ISS + IBS + CBS + CST + cClassTrib | Parcial | ISS/PIS/COFINS/CSLL em `TaxResolveResponse` | Zero campos IBS/CBS/cClassTrib | **P0** |
| Município origem/destino | Atende | `ExeqNfseV1` + endereços prestador/tomador | — | — |
| JSONB extensível (`future_taxes`) | Parcial | `focus_field_overrides`, `payload_flags` | Padrão existe; não aplicado ao snapshot P0 | P1 |

**Arquivos:** `nfse-v1.ts`, `fiscal.ts`, `0006_nf_issue.sql`, `build-nfse-v1.ts`

---

### Pilar 4 — Provider Domain

| Exigência RFC | Estado atual | Evidência | Gap | Risco |
|---------------|--------------|-----------|-----|-------|
| Interface `FiscalProvider` | Parcial | `INfseProvider`: submit, consult, cancel | Falta `issue()` alias, `preview()`, `validate()` | P1 |
| Focus / Betha plugáveis | Atende | Factory + resolver por IBGE | Betha congelado (`NFSE_ROUTING_POLICY=focus_only`) | P1 |
| NacionalProvider / SefazProvider | Ausente | — | Roadmap | P2 |
| Credenciais por tenant plugável | Parcial | `secret_vault` enum-bound | Acoplamento por `NfseProviderKind` | P1 |
| Falha de parceiro não derruba core | Parcial | BullMQ retry + state machine `failed` | Sem circuit breaker, sem fallback provider | P1 |

**Arquivos:** `nfse-provider.types.ts`, `nfse-provider.factory.ts`, `docs/BETHA_PROVIDER_ARCHITECTURE.md`

---

### Pilar 5 — Observabilidade fiscal

| Exigência RFC | Estado atual | Gap | Risco |
|---------------|--------------|-----|-------|
| `TaxRuleResolved` | Ausente | Logs Pino apenas | P1 |
| `TaxRuleNotFound` | Parcial | Erro HTTP 422 | Sem métrica/span | P1 |
| `CatalogPublished` / `CatalogRolledBack` | Ausente | — | P1 |
| `TaxPreviewFailed` | Ausente | Sem endpoint preview | P1 |
| `ProviderRejected` | Parcial | `nf_issue_event.metadata` | Sem export OTel/Prometheus | P1 |
| OpenTelemetry | Ausente | Zero deps `@opentelemetry/*` | P1 |

---

### Pilar 6 — Análise de layouts (IBS/CBS/cClassTrib)

| Gateway | Suporte IBS/CBS no repo | Gap |
|---------|-------------------------|-----|
| Focus NFe Nacional | DPS v1.00 mapeado; sem tags reforma | **Análise externa pendente** |
| Betha ABRASF | Skeleton SOAP | Pendente |
| NFS-e Nacional / Serpro | Via Focus indiretamente | Pendente comparação sandbox |
| Sefaz direto | Ausente | N/A |

**Entregável #6 dedicado** — este GAP confirma: **nenhum campo IBS/CBS implementado ou validado**.

---

### Pilar 7 — Eventos assíncronos

| Exigência RFC | Estado atual | Gap |
|---------------|--------------|-----|
| Emitir → Processando → Autorizado | Atende | State machine `nf_issue` |
| Evento recebido (webhook NF) | Parcial | Polling Focus; webhook billing separado |
| Mapeamento apuração | Ausente | — |
| Split payment gatilho | Ausente | — |
| Event bus (replay) | Ausente | BullMQ ≠ event streaming |

**Arquivos:** `workers/`, `nf-issue.state-machine`, `0006_nf_issue.sql`

---

### Pilar 8 — Feature Flags + JSONB

| Flag RFC | Estado | Gap |
|----------|--------|-----|
| `FEATURE_IBS` | Ausente | — |
| `FEATURE_CBS` | Ausente | — |
| `FEATURE_PREVIEW_TAX` | Ausente | — |
| `FEATURE_ACCOUNTANT_PORTAL` | Ausente | — |
| `FEATURE_TRANSITION_MODE` | Ausente | — |
| Flags por tenant | Ausente | Só env global (`env.ts`) |
| JSONB split/cashback/IS | Parcial | `payload_flags`, `settings JSONB` |

---

## 3. GAP por princípio inegociável RFC

### 3.1 Orientação absoluta a dados

| Violação potencial | Local | Severidade |
|--------------------|-------|------------|
| IBGE pilot hardcoded | `pilot-municipios.ts`, scripts homolog | Média — aceitável piloto, proibido motor IBS |
| Default fiscal profile name | `tax-resolve.service.ts` | Média |
| Routing policy env | `NFSE_ROUTING_POLICY` | Baixa (infra) |
| Alíquotas em TS | **Não encontrado** — alíquotas vêm do catálogo | Conforme |

### 3.2 Isolamento de domínios

| Aspecto | Estado |
|---------|--------|
| Motor ISS acoplado a `municipal_tax_rules` | Sim — legado |
| Módulo IBS/CBS separado | **Não existe** |
| Risco de contaminar ISS ao adicionar IBS | **Alto** se implementado no mesmo service |

**Recomendação ADR-001:** novo pacote `packages/fiscal-engine/` ou schema `exeq_fiscal_2026` isolado.

### 3.3 Preservação de margem operacional

| Mecanismo | Estado |
|-----------|--------|
| Fila assíncrona emissão | Atende (BullMQ) |
| Mock providers (FOCUS_MOCK) | Atende |
| Channel debounce + LLM fallback | Atende |
| Circuit breaker provider | Ausente |
| Emissão continua se catálogo IBS falhar | N/A — IBS inexistente |

---

## 4. Inventário de ativos reutilizáveis (não descartar)

1. **`INfseProvider`** — evoluir para `FiscalProvider` superset  
2. **`publish-governance.ts`** — base para `tax_catalog_approvals`  
3. **`fiscal_profiles` + `municipal_tax_rules`** — motor ISS legado preservado  
4. **`nf_issue` + `nf_issue_event`** — spine assíncrona existente  
5. **RLS multi-tenant** — migrations 0001/0009  
6. **Canal WhatsApp** — interceptação preditiva (base item 14)  
7. **Padrão JSONB + Zod** — extensão `future_taxes` sem migration destrutiva  

---

## 5. Itens bloqueantes antes de código produtivo (P0)

1. Aprovação DER futuro (`07-DER-FUTURO.md`)  
2. ADR isolamento domínio IBS/CBS (`adr/001-domain-isolation.md`)  
3. Especificação `tax_snapshot` imutável (append-only)  
4. Plano feature flags por tenant  
5. Análise layouts IBS/CBS (item 6) — dependência externa Focus/Serpro  

---

## 6. Estimativa de esforço (ordem de grandeza)

| Fase | Escopo | Janela |
|------|--------|--------|
| Sprint 0 — Fundação | Snapshot P0, flags, OTel, publish history | Q3/2026 |
| Sprint 1 — Preview + Provider validate | `preview()`, `validate()`, eventos domínio | Q4/2026 |
| Sprint 2 — Motor IBS/CBS (sandbox) | Engine isolada, sem produção | 2027 H1 |
| Sprint 3 — Transição híbrida ISS+IBS | Convivência, item 20 | 2027–2029 |
| Sprint 4 — Split payment / apuração | Event bus, gatilhos financeiros | 2028+ |

---

## 7. Conclusão

O repositório **atende parcialmente** os pilares 1, 2, 4 e 7 no contexto **NFS-e municipal ISS**. **Não atende** os requisitos de Reforma Tributária (IBS/CBS), snapshot jurídico P0 formal, feature flags granulares e observabilidade fiscal exigida pela RFC.

A evolução deve ser **aditiva e isolada**: preservar 100% do cálculo ISS legado (item 15) enquanto constrói paralelamente o domínio `fiscal-2026`.

**Status:** Aguardando revisão Engenharia Exeq para liberar Sprint 0.
