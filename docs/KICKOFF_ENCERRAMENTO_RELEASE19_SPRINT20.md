# Encerramento — Release 19 + Sprint 20

| Campo | Valor |
|-------|-------|
| **Base** | `exeq-nfse-core` |
| **Data aceite PO** | 2026-06-21 |
| **Autorização** | PO — encerrar sprint atual; testes WhatsApp real deferidos para sprints de QA |

---

## Release 19 — Canal WhatsApp conversacional

**Status:** ✅ **ENCERRADA** (desenvolvimento)

| Marco | Entrega |
|-------|---------|
| M0.1–M0.3 | Parser canal, coleta V11A, merge draft, reset “nova nota” |
| IA / LLM | Extração com filtro anti-mock; preview tributário |
| Gateway prod | Focus produção piloto-sp (`test:sprint19`) |

**Deferido (QA dedicada):**

- Reteste manual WhatsApp (cenário Ricardo 22:02)
- `homolog:channel:gate` + checklist `QA_CHECKLIST_N8N_V15_PO.md`
- `release19.ai-channel.test.ts` (R19-02, R19-03)

**Comandos regressão canal (CI):**

```powershell
npm run build -w @exeq/shared
npm run test:api -- --run tests/channel-missing-fields.integration.test.ts
npm run test:sprint19
```

---

## Sprint 20 — Hypercare DX

**Status:** ✅ **ENCERRADA** (código + doc operador)

| ID | Story | Evidência |
|----|-------|-----------|
| OP-20-01 | Hint homolog sandbox cobranças | `ChargeDetailPage.tsx` |
| OP-20-02 | `hypercare:report --fail-on-threshold` | `scripts/hypercare-report.mjs` |
| OP-20-03 | Export webhooks failed CSV | `scripts/hypercare-export-webhooks.mjs` |
| OP-20-04 | Doc operador | `docs/OPERACAO_HYPERCARE_DASHBOARD.md` |
| OP-20-05 | Scripts npm | `test:sprint20` |

```powershell
npm run test:sprint20
```

---

## Próxima sprint

→ [KICKOFF_DESENVOLVIMENTO_SPRINT21.md](./KICKOFF_DESENVOLVIMENTO_SPRINT21.md)
