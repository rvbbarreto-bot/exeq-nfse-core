# [RFC-0020] Entregável #16 — Plano de Rollback de Infraestrutura

**Status:** Rascunho para revisão  
**Objetivo:** contingência imediata se feature flag fiscal ou migration causar degradação  
**RTO alvo:** < 5 min (piloto) | < 15 min (produção)

---

## 1. Escopo de rollback

| Camada | Rollback | Tempo estimado |
|--------|----------|----------------|
| Feature flags tenant | Toggle `enabled=false` | < 1 min |
| Global kill switch | `FISCAL_FLAGS_GLOBAL_DISABLE=true` | < 1 min |
| API + Worker | Redeploy versão anterior | 3–5 min |
| Migration schema | Script DOWN (staging first) | 5–15 min |
| Catálogo fiscal | Rollback version (publish history) | 5 min |
| Provider Focus | Revert env `FOCUS_BASE_URL` | 2 min + restart |
| Canal WhatsApp | Reimport workflow n8n anterior | 3 min |

---

## 2. Kill switches

### 2.1 Feature flags (preferencial)

```sql
-- Emergência: desliga IBS/CBS/transição para todos tenants
UPDATE exeq_core.tenant_feature_flags
SET enabled = false, updated_at = now()
WHERE flag_key IN ('FEATURE_IBS', 'FEATURE_CBS', 'FEATURE_TRANSITION_MODE');
```

**Efeito:** `FiscalOrchestrator` cai para `LegacyIssStrategy` only (ADR-002).

### 2.2 Env global

| Variável | Valor rollback | Efeito |
|----------|----------------|--------|
| `FISCAL_FLAGS_GLOBAL_DISABLE` | `true` | Ignora todas flags fiscais novas |
| `NFSE_ROUTING_POLICY` | `focus_only` | Desliga Betha experimental |
| `FOCUS_MOCK` | `true` | Dev/staging only — mock emissão |
| `CHANNEL_DEBOUNCE_ENABLED` | `false` | Canal processa msg a msg (legado) |

**Restart obrigatório:** API + Worker após mudança env.

---

## 3. Rollback por cenário

### Cenário A — Degradação performance pós-migration `0019+`

**Sintoma:** queries lentas, locks PG, p95 emissão > 5 min

| Passo | Ação |
|-------|------|
| 1 | `FISCAL_FLAGS_GLOBAL_DISABLE=true` |
| 2 | Pausar worker: `docker stop nfse-worker` ou scale 0 |
| 3 | Executar migration DOWN (se aplicável): `npm run migrate:down` |
| 4 | Restart API/worker versão N-1 |
| 5 | Validar `npm run test:fiscal-p0-extended` |
| 6 | Reativar worker |

**Migration DOWN script:** incluir em cada `0019+` arquivo `.down.sql`.

### Cenário B — Catálogo publicado incorreto

**Sintoma:** alíquotas erradas, TaxRuleNotFound spike

| Passo | Ação |
|-------|------|
| 1 | Identificar versão anterior em `tax_catalog_publish_history` |
| 2 | Executar `rollbackCatalog(toVersionId)` — republicar versão N-1 |
| 3 | Evento `CatalogRolledBack` + alerta |
| 4 | Validar emissão teste Atibaia |

**Nota:** ISS legado nunca deletar regras — supersede only.

### Cenário C — Provider Focus indisponível

**Sintoma:** `ProviderRejected` 5xx, timeout

| Passo | Ação |
|-------|------|
| 1 | Pausar fila emissão (BullMQ pause) |
| 2 | Comunicar tenants (status page) |
| 3 | Se homolog: `FOCUS_MOCK=true` temporário |
| 4 | Retry jobs após restabelecimento |
| 5 | Circuit breaker abre após 5 falhas (proposto Sprint 1) |

### Cenário D — Canal WhatsApp loop / spam

**Sintoma:** respostas duplicadas, debounce falhou

| Passo | Ação |
|-------|------|
| 1 | `CHANNEL_DEBOUNCE_ENABLED=false` + restart API |
| 2 | Reimport workflow: `npm run channel:import-workflow -- --version previous` |
| 3 | Flush Redis keys `channel:debounce:*` |
| 4 | Validar E2E uma mensagem |

### Cenário E — Snapshot P0 corrompido

**Sintoma:** hash mismatch audit

| Passo | Ação |
|-------|------|
| 1 | Desativar dual-write snapshot |
| 2 | Emissão continua com `resolved_params` legado |
| 3 | Investigar backfill; **nunca** UPDATE snapshot |

---

## 4. Procedimento deploy reverso

```powershell
# 1. Tag release atual
git tag release-$(Get-Date -Format yyyyMMdd-HHmm)

# 2. Checkout versão estável anterior
git checkout <tag-estavel-anterior>

# 3. Rebuild + restart
npm ci
npm run build -w @exeq/api
docker compose restart api worker

# 4. Smoke
npm run homolog:channel:gate
npm run test:fiscal-p0-extended
```

---

## 5. Backup e restore

| Asset | Frequência | Retenção | Restore test |
|-------|------------|----------|--------------|
| PostgreSQL full | Diário | 30 dias | Mensal staging |
| Redis RDB | Opcional | 7 dias | Canal debounce |
| n8n workflow JSON | Git (repo) | ∞ | `channel:import-workflow` |
| `.env` / vault | Manual seguro | — | Runbook secrets |

**Comando backup:**

```bash
pg_dump -Fc -h localhost -p 5433 -U exeq exeq_core > backup_$(date +%Y%m%d).dump
```

---

## 6. Checklist pré-deploy (evitar rollback)

- [ ] Migration testada UP + DOWN em staging
- [ ] `test:fiscal-p0-extended` verde
- [ ] Feature flags default `false`
- [ ] Kill switch documentado no runbook ops
- [ ] Tag git release criada
- [ ] Backup PG < 24h

---

## 7. Comunicação

| Severidade | Quem avisa | Canal |
|------------|------------|-------|
| P0 — emissão parada | Tech lead → PO | WhatsApp + email |
| P1 — degradação | Ops | Slack/status |
| P2 — rollback catálogo | Contador + admin tenant | Email |

---

## 8. Pós-mortem template

1. Timeline incidente  
2. Flag/migration gatilho  
3. Rollback executado (passos reais)  
4. Dados impactados (issues, snapshots)  
5. Ação preventiva + ADR update  

---

## 9. Referências

- [10-FEATURE-FLAGS-PLAN.md](./10-FEATURE-FLAGS-PLAN.md)
- [09-DATA-MIGRATION-PLAN.md](./09-DATA-MIGRATION-PLAN.md)
- `docker-compose.yml`, `docker-compose.channel.yml`
- [RUNBOOK_CHANNEL_STACK_OPCAO_B.md](../runbooks/RUNBOOK_CHANNEL_STACK_OPCAO_B.md)
