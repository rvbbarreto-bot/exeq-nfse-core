# [RFC-0020] Entregável #3 — Impact Assessment (APIs)

**Status:** Rascunho

---

## APIs existentes — impacto previsto

| Endpoint | Breaking? | Mudança |
|----------|-----------|---------|
| `POST /v1/nf/issues` (emit) | Não | Response passa a incluir `tax_snapshot_id` (additive) |
| `GET /v1/nf/issues/:id` | Não | Campo `snapshot` embed opcional |
| `POST /v1/fiscal/catalogs/publish` | Não | Passa a gravar `publish_history` |
| `GET /v1/fiscal/rules` | Não | — |
| **Novo** `POST /v1/fiscal/preview` | N/A | Behind `FEATURE_PREVIEW_TAX` |

---

## Contratos shared (`@exeq/shared`)

| Tipo | Impacto |
|------|---------|
| `TaxResolveResponse` | Estendido com `ibs?`, `cbs?` opcionais — **backward compatible** |
| `ExeqNfseV1` | Novo bloco `tributacao_reforma JSONB` — opcional até 2027 |
| `EmitNfseRequest` | Sem breaking change |

---

## Versionamento API

- Header `X-Exeq-Fiscal-Engine: iss_legacy | hybrid | ibs_cbs_v1` em responses  
- OpenAPI bump minor (v1.x → v1.y), não v2 até 2028  

---

## Clientes afetados

| Cliente | Risco |
|---------|-------|
| Admin SPA | Baixo — campos novos opcionais |
| n8n WhatsApp V15 | Médio — preview antes confirmar (item 14) |
| Robot regression | Baixo — golden files ISS preservados |
