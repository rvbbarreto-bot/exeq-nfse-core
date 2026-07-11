# [RFC-0020] Entregável #20 — Convivência Híbrida ISS × IBS/CBS

**Status:** Rascunho para revisão  
**Período:** 2027–2032 (transição LC 214/2025)  
**Motor:** `TransitionStrategy` (ADR-002) + `FEATURE_TRANSITION_MODE`

---

## 1. Contexto regulatório

A Reforma Tributária prevê convivência entre:

- **ISS** (imposto municipal legado sobre serviços)
- **IBS** (Imposto sobre Bens e Serviços — competência compartilhada)
- **CBS** (Contribuição sobre Bens e Serviços — federal)

Durante a transição, uma mesma NFS-e pode conter **ambos** ISS e tags IBS/CBS (conforme NT SEFIN e layout DPS).

---

## 2. Princípios de implementação

1. **ISS legado intocado** — cálculo via `LegacyIssStrategy` preserva golden files P0
2. **IBS/CBS aditivo** — bloco separado em `resolved_taxes` e DPS
3. **Snapshot híbrido** — `engine: "hybrid"` congela ambos
4. **Flag controlada** — `FEATURE_TRANSITION_MODE` por tenant
5. **Zero hardcode** — alíquotas transição via `tax_rate_entries` (#19)

---

## 3. Cenários de teste obrigatórios

### Cenário 1 — ISS only (baseline P0)

| Campo | Valor |
|-------|-------|
| Competência | 2026-06-15 |
| Município | Atibaia (3504107) |
| Serviço | 1.01 Simples Nacional |
| Flags | all false |
| Motor | LegacyIssStrategy |
| Esperado | Snapshot idêntico golden file; sem tags IBS/CBS no DPS |

**Comando:** `npm run test:fiscal-p0-extended`

---

### Cenário 2 — Transição híbrida (2027)

| Campo | Valor |
|-------|-------|
| Competência | 2027-06-15 |
| Município | Atibaia (3504107) |
| Serviço | 1.01 |
| Flags | `FEATURE_TRANSITION_MODE=true`, `FEATURE_IBS=true`, `FEATURE_CBS=true` |
| Motor | TransitionStrategy |
| Esperado | ISS calculado (legado) + IBS/CBS sandbox no snapshot |

**Snapshot esperado (estrutura):**

```json
{
  "engine": "hybrid",
  "legislation_version": "TRANSITION-2027-v1",
  "resolved_taxes": {
    "iss": { "base": 10000, "rate": 2.0, "amount": 200 },
    "ibs": { "base": 10000, "rate": 0.1, "amount": 10, "cst": "TBD" },
    "cbs": { "base": 10000, "rate": 0.9, "amount": 90, "cst": "TBD" },
    "pis_cofins": { "...": "legado se aplicável" }
  },
  "future_taxes": {}
}
```

---

### Cenário 3 — ISS reduzido + IBS crescente (2029)

| Campo | Valor |
|-------|-------|
| Competência | 2029-03-01 |
| Legislação | `TRANSITION-2029-v2` (seed) |
| Esperado | ISS rate menor vs 2027; IBS rate maior; total carga documentado |

---

### Cenário 4 — Preview híbrido no canal WhatsApp

| Passo | Ação |
|-------|------|
| 1 | Cliente envia dados completos |
| 2 | `POST /v1/fiscal/preview` com competence 2027 |
| 3 | Bot responde: "ISS R$ X + IBS R$ Y + CBS R$ Z (transição)" |
| 4 | Cliente CONFIRMA → emissão |

**Flag:** `FEATURE_PREVIEW_TAX=true`

---

### Cenário 5 — Município sem regra IBS (fallback)

| Campo | Valor |
|-------|-------|
| IBGE | Município piloto sem seed IBS |
| Esperado | ISS emitido; IBS omitido ou zero; log `TaxRuleNotFound` scope=ibs |
| Margem operacional | Emissão **não** falha se IBS missing (RFC §1) |

---

### Cenário 6 — Regressão: flag transition off

| Campo | Valor |
|-------|-------|
| Competência | 2027-06-15 |
| Flags | all false |
| Esperado | Comportamento idêntico cenário 1 (ISS only) |

---

## 4. Mapeamento DPS / Focus (pendente NT)

| Campo interno | Tag DPS (provisório) | Status gateway |
|---------------|----------------------|----------------|
| `resolved_taxes.iss` | `<vISS>` legado | Focus OK |
| `resolved_taxes.ibs` | TBD NT SEFIN | **Análise externa** |
| `resolved_taxes.cbs` | TBD NT SEFIN | **Análise externa** |
| `c_class_trib` | TBD | **Análise externa** |

**Ação Sprint 1:** documento comparativo Focus vs Serpro sandbox (RFC item 6).

**Até lá:** IBS/CBS apenas em snapshot interno; DPS emite ISS legado (modo degradado controlado).

---

## 5. Fluxo TransitionStrategy

```mermaid
flowchart TD
    IN[EmitNfseRequest + competence_date]
    FF{FEATURE_TRANSITION_MODE?}
    LEG[LegacyIssStrategy.calculate]
    IBS[Fiscal2026Engine.calculateIbsCbs]
    MERGE[Merge TaxSnapshot hybrid]
    BUILD[build-nfse-v1 + future_taxes block]
    PROV[Provider submit]

    IN --> FF
    FF -->|false| LEG
    FF -->|true| LEG
    FF -->|true| IBS
    LEG --> MERGE
    IBS --> MERGE
    MERGE --> BUILD
    BUILD --> PROV
```

---

## 6. Validações cruzadas

| Validação | Regra |
|-----------|-------|
| ISS baseline | Hash payload cenário 1 = golden |
| Soma tributos | base × rate coerente por imposto |
| Competência boundary | 2026-12-31 ISS only; 2027-01-01 híbrido se flag |
| Snapshot engine | `hybrid` iff transition flag + IBS/CBS presentes |
| Cancelamento | Cancel ISS-only path funciona com snapshot híbrido |

---

## 7. Suíte de testes proposta

**Arquivo:** `apps/api/tests/fiscal-hybrid-transition.test.ts`

| Teste | Tipo |
|-------|------|
| `iss_only_2026_matches_golden` | integration |
| `hybrid_2027_snapshot_structure` | unit |
| `transition_flag_off_ignores_ibs` | unit |
| `missing_ibs_rule_degrades_gracefully` | integration |
| `preview_returns_iss_and_ibs_breakdown` | e2e |

**CI job:** `legacy-iss-guard` + `hybrid-transition` (flag on sandbox only).

---

## 8. Matriz decisão motor

| competence | FEATURE_TRANSITION | FEATURE_IBS | FEATURE_CBS | Motor |
|------------|:------------------:|:-------------:|:-----------:|-------|
| < 2027 | * | * | * | LegacyIss |
| >= 2027 | false | * | * | LegacyIss |
| >= 2027 | true | false | false | LegacyIss |
| >= 2027 | true | true | false | Hybrid (ISS+IBS) |
| >= 2027 | true | true | true | Hybrid (full) |
| >= 2032 | true | true | true | Fiscal2026 (ISS sunset) |

---

## 9. Riscos

| Risco | Mitigação |
|-------|-----------|
| NT SEFIN muda tags | JSONB `future_taxes`; adapter versionado |
| Double taxation | Contador valida catálogo transição |
| Focus rejeita DPS híbrido | Modo degradado ISS-only + alerta |
| Regressão ISS | Golden P0 CI gate (#15) |

---

## 10. Cronograma

| Fase | Entrega |
|------|---------|
| Sprint 0 | Snapshot structure `engine: hybrid` (sem IBS real) |
| Sprint 1 | Preview endpoint + testes cenário 1–2 |
| Sprint 2 | Seed LC214 + TransitionStrategy sandbox |
| 2027 H1 | Piloto tenant com flag |
| 2028+ | DPS híbrido real pós NT |

---

## 11. Critérios de aceite

- [ ] Cenário 1: hash golden inalterado
- [ ] Cenário 2: snapshot contém ISS + IBS + CBS
- [ ] Cenário 5: emissão ISS ok sem regra IBS
- [ ] Cenário 6: flag off = cenário 1
- [ ] Documentação contador aprova alíquotas seed transição

---

## 12. Referências

- [adr/002-coexistence-strategy.md](./adr/002-coexistence-strategy.md)
- [19-LEGISLATION-VERSIONING.md](./19-LEGISLATION-VERSIONING.md)
- [15-LEGACY-ISS-REGRESSION.md](./15-LEGACY-ISS-REGRESSION.md)
- [12-PROVIDER-ABSTRACTION.md](./12-PROVIDER-ABSTRACTION.md)
- `apps/api/fixtures/fiscal-p0/`
