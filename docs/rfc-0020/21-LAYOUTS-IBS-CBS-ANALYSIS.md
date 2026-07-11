# [RFC-0020] Análise comparativa de layouts — IBS/CBS/cClassTrib

**Status:** Sprint 1 — baseline Jun/2026  
**Escopo:** Mapeamento preliminar para planejamento Sprint 2 (motor IBS/CBS)

---

## Resumo executivo

| Gateway | Layout atual Exeq | ISS legado | IBS/CBS nativo | cClassTrib | Recomendação |
|---------|-------------------|------------|----------------|------------|--------------|
| **Focus NFe `/v2/nfsen`** | DPS 1.00 mapeado | ✅ | ❌ não mapeado | ❌ | Manter via adapter; monitorar NT |
| **Betha ABRASF/DPS** | Skeleton | Parcial | ❌ | ❌ | Congelado (`focus_only`) |
| **NFS-e Nacional (SEFIN)** | Via Focus | ✅ | ⏳ NT pendente | ⏳ | Acompanhar sandbox Serpro |
| **Serpro direto** | N/A | N/A | ⏳ | ⏳ | Não prioritário 2026 |
| **Sefaz UF** | N/A | N/A | N/A | N/A | Fora escopo piloto SP |

**Conclusão Sprint 1:** Emissão produção permanece **ISS-only** via Focus DPS. Campos IBS/CBS serão armazenados em `tax_snapshot.future_taxes` até NT oficial definir tags DPS.

---

## Focus NFe — DPS Nacional (implementado)

**Adapter:** `apps/api/src/modules/integration/focus/focus-nfsen.adapter.ts`

| Campo Exeq | Campo Focus | IBS/CBS |
|------------|-------------|---------|
| `tributacao.iss_aliquota` | calculado → `valor_iss` | ISS legado |
| `servico.codigo` | `codigo_tributacao_nacional_iss` | ISS |
| PIS/COFINS | `situacao_tributaria_pis_cofins` | Federal legado |
| — | — | **Sem tag IBS/CBS** |

Preview Sprint 1 expõe `focus_payload_sample` no response para validação pré-emissão.

---

## Betha

Provider congelado para Atibaia (PO focus_only). Adapter RPS/DPS validado em dry-run via `validate()` — não suporta reforma.

---

## Estratégia Exeq (Sprint 2+)

1. Monitorar Notas Técnicas SEFIN/Serpro trimestralmente  
2. Estender `FocusNfsenSubmitPayload` quando tags estáveis  
3. Preencher `future_taxes` no snapshot antes do DPS híbrido  
4. Feature flags `FEATURE_IBS` / `FEATURE_CBS` controlam inclusão no payload  

---

## Referências

- [Focus NFS-e Nacional — EmissaoDPSXml](https://campos.focusnfe.com.br/nfse_nacional/EmissaoDPSXml.html)
- [12-PROVIDER-ABSTRACTION.md](./12-PROVIDER-ABSTRACTION.md)
- [20-HYBRID-TAX-SCENARIOS.md](./20-HYBRID-TAX-SCENARIOS.md)
