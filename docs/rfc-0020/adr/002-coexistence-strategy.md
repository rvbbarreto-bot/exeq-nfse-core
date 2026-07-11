# ADR-002 — Coexistência Legacy ISS × Motor Fiscal 2026

**Status:** Proposto  
**Relacionado:** ADR-001, RFC-0020 item 8

---

## Decisão

Implementar **Strategy Pattern** em runtime:

```
FiscalOrchestrator
 ├── LegacyIssStrategy      (municipal_tax_rules → TaxResolveResponse)
 ├── TransitionStrategy     (ISS + IBS/CBS parcial — FEATURE_TRANSITION_MODE)
 └── Fiscal2026Strategy     (IBS/CBS only — FEATURE_IBS + FEATURE_CBS)
```

Seleção determinada por:

1. Feature flags do tenant (`tenant.settings.fiscal_flags JSONB`)
2. Data de competência vs `legislation_version.valid_from`
3. Município destino (piloto vs nacional)

---

## Regras de ouro

| Cenário | Motor | Snapshot |
|---------|-------|----------|
| Competência < 2027-01-01 | LegacyIssStrategy | `engine: "iss_legacy"` |
| Transição 2027–2029 | TransitionStrategy | `engine: "hybrid"` + `future_taxes JSONB` |
| Pós-transição | Fiscal2026Strategy | `engine: "ibs_cbs_v1"` |

Nunca misturar cálculo ISS legado com override TS de alíquota IBS.

---

## Testes obrigatórios

- Fixture P0: emissão Atibaia 1.01 Simples — snapshot ISS idêntico ao baseline hash
- Golden files em `apps/api/fixtures/fiscal-p0/` preservados
