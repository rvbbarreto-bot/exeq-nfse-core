# [RFC-0020] Entregável #15 — Regressão ISS Legado

**Status:** Parcial — suíte existente

---

## Baseline protegido

| Suíte | Comando | Escopo |
|-------|---------|--------|
| Fiscal P0 extended | `npm run test:fiscal-p0-extended` | Snapshots adapter Focus/Betha |
| Shared fiscal | `npm run test -w @exeq/shared` | Catálogo, validação, prevalidate |
| API phase tests | `npm run test:phase10 -w @exeq/api` | Emissão state machine |
| Robot smoke | `npm run robot:smoke` | E2E homolog |

---

## Golden files (não alterar sem ADR)

```
apps/api/fixtures/fiscal-p0/adapter-snapshots/
  nfsen_3504107_atibaia_101_simples.request.json
  nfsen_3507605_braganca_paulista_101_simples.request.json
  nfsen_3528502_mairipora_101_simples.request.json
```

---

## Critério de aceite RFC

Qualquer PR que toque `tax-resolve.service.ts`, `municipal_tax_rules` ou `build-nfse-v1.ts`:

1. `npm run test:fiscal-p0-extended` verde  
2. Hash `payload_hash` baseline inalterado para fixtures P0  
3. Sem diff em alíquotas ISS resolvidas para competência fixa  

---

## CI gate proposto

Adicionar job `legacy-iss-guard` no pipeline — bloqueia merge se snapshot ISS divergir.
