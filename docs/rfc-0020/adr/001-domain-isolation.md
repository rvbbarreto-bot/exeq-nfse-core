# ADR-001 — Isolamento do Domínio Fiscal IBS/CBS

**Status:** Proposto  
**Data:** 2026-06  
**Decisores:** Engenharia Exeq, Arquitetura Corporativa  
**Contexto:** RFC-0020, EC 132/2023, LC 214/2025

---

## Contexto

O `exeq-nfse-core` possui motor fiscal legado centrado em:

- `municipal_tax_rules` + `tax_rule_catalogs`
- Resolução ISS/PIS/COFINS via `tax-resolve.service.ts`
- Emissão NFS-e via `INfseProvider` (Focus/Betha)

A Reforma Tributária introduz IBS, CBS, cClassTrib, split payment e regimes de transição **incompatíveis** com o modelo municipal ISS puro.

---

## Decisão

1. Criar **domínio fiscal paralelo** `FiscalEngine2026` em boundary isolado:
   - Pacote: `packages/fiscal-engine/` (proposto)
   - Schema DB: `exeq_fiscal` (novo schema PostgreSQL, migrations `0019+`)
2. **Proibir** imports de `fiscal-engine` dentro de `tax-resolve.service.ts` e vice-versa.
3. Orquestração via **facade** `FiscalOrchestrator` em `apps/api`:
   - Entrada: `EmitNfseRequest` + tenant + competence date
   - Saída: `TaxSnapshot` imutável + payload provider
4. Motor legado permanece **read-only** para ISS até 2032; alterações somente via catálogo CSV.

---

## Consequências

### Positivas
- Zero regressão ISS em refactors IBS
- Snapshots jurídicos separados por versão de motor
- Feature flags controlam qual motor participa da emissão

### Negativas
- Duplicação temporária de entidades (perfil fiscal estendido)
- Facade adicional na esteira de emissão (+latência ~5ms)

---

## Alternativas rejeitadas

| Alternativa | Motivo rejeição |
|-------------|-----------------|
| Estender `municipal_tax_rules` com colunas IBS | Migration hell 2027–2029; acoplamento |
| Hardcode alíquotas transição em TS | Viola princípio RFC §1 |
| Substituir motor ISS de uma vez | Risco operacional PO |

---

## Conformidade RFC

- §1 Orientação a dados: motor 2026 consome apenas catálogo versionado  
- §1 Isolamento: boundary explícito  
- §1 Margem operacional: falha IBS não impede emissão ISS-only (flag)
