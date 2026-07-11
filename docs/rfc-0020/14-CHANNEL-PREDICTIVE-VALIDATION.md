# [RFC-0020] Entregável #14 — Canais (WhatsApp) — Validação Preditiva

**Status:** Parcial — base operacional existente

---

## Estado atual (canal WhatsApp)

| Capacidade | Arquivo | Status |
|------------|---------|--------|
| Parser V11A + natural language | `channel-labeled-parser.ts`, `channel-consolidated-parser.ts` | Atende |
| Gate confirmação (tomador obrigatório) | `isChannelDraftReadyForConfirm()` | Atende |
| IBGE lookup | `ibge-lookup.service.ts` | Atende |
| LLM fallback | `llm-extraction.service.ts` | Atende |
| Validação tributária pré-emissão | — | **Ausente** |

---

## Fluxo proposto (pós-RFC)

```
Mensagem WhatsApp
  → Parser draft
  → POST /v1/fiscal/preview  (FEATURE_PREVIEW_TAX)
  → Se erro tributário: resposta amigável ANTES de ready_to_confirm
  → Confirmação
  → Emissão + tax_snapshot
```

---

## Erros interceptáveis na ponta

| Código | Mensagem cliente |
|--------|------------------|
| E0240 | CEP × município tomador incoerente |
| TaxRuleNotFound | Serviço/município sem regra no catálogo |
| Preview IBS | Alíquota transição não configurada |

---

## Referência operacional

- [QA_CHECKLIST_N8N_V15_PO.md](../QA_CHECKLIST_N8N_V15_PO.md)  
- `scripts/homolog-test-fixtures.mjs` — dados válidos tomador/prestador
