# [RFC-0020] Entregável #19 — Versionamento da Legislação

**Status:** Rascunho para revisão  
**Base legal:** EC 132/2023, LC 214/2025, Notas Técnicas SEFIN/Serpro  
**Princípio RFC:** zero hardcode — vigência temporal via catálogo indexado

---

## 1. Problema

Alíquotas e regras tributárias variam no tempo (transição ISS → IBS/CBS 2027–2032). O motor fiscal deve:

1. Resolver regra pela **data de competência** da NFS-e
2. Congelar versão da legislação no `tax_snapshot`
3. Suportar agendamento de vigências futuras sem migration destrutiva

---

## 2. Estado atual

| Aspecto | Implementação | Gap |
|---------|---------------|-----|
| Versão catálogo | `tax_rule_catalogs.version INT` | Não imutável por versão |
| Vigência regra | Colunas parciais em rules | Sem index temporal robusto |
| Legislação LC 214 | Ausente | Tabela dedicada |
| Snapshot legislação | Ausente | Sem FK |

**Arquivo:** `municipal_tax_rules` em `0001_init.sql`

---

## 3. Modelo proposto

### 3.1 Entidades

```sql
-- Schema exeq_fiscal
CREATE TABLE exeq_fiscal.legislation_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(64) NOT NULL UNIQUE,     -- ex: LC214-2025-v1
  title TEXT NOT NULL,
  valid_from DATE NOT NULL,
  valid_to DATE,                          -- NULL = vigente indefinido
  source_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE exeq_fiscal.tax_rate_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legislation_version_id UUID NOT NULL REFERENCES exeq_fiscal.legislation_versions(id),
  tax_type VARCHAR(16) NOT NULL,          -- iss | ibs | cbs | pis | cofins
  ibge_code CHAR(7),                      -- NULL = federal
  service_code VARCHAR(16),
  c_class_trib VARCHAR(16),               -- futuro
  rate_percent NUMERIC(8,4) NOT NULL,
  valid_from DATE NOT NULL,
  valid_to DATE,
  metadata JSONB NOT NULL DEFAULT '{}'
);
```

### 3.2 Relação catálogo ↔ legislação

```
tax_rule_catalogs
  └── tax_catalog_versions (imutável por publish)
        └── legislation_version_id FK
              └── tax_rate_entries (seed LC 214)
```

---

## 4. Algoritmo de resolução temporal

```typescript
function resolveLegislation(competenceDate: Date, ibge: string, serviceCode: string) {
  const legislation = findLegislationVersion(competenceDate); // valid_from <= date <= valid_to
  const rates = findRateEntries({
    legislationVersionId: legislation.id,
    ibge,
    serviceCode,
    competenceDate,
  });
  return { legislation, rates };
}
```

**Prioridade:**

1. Regra tenant-specific (`municipal_tax_rules`) se publicada
2. Fallback `tax_rate_entries` legislação federal
3. Erro `TaxRuleNotFound` se nenhuma

---

## 5. Chaves indexadas

```sql
-- Resolução por competência
CREATE INDEX idx_legislation_valid ON exeq_fiscal.legislation_versions
  (valid_from, valid_to);

CREATE INDEX idx_rate_resolve ON exeq_fiscal.tax_rate_entries
  (legislation_version_id, tax_type, ibge_code, service_code, valid_from, valid_to);
```

---

## 6. Seed inicial (LC 214 sandbox)

| code | valid_from | valid_to | Notas |
|------|------------|----------|-------|
| `LC214-2025-v1` | 2025-01-01 | NULL | Lei publicada |
| `TRANSITION-2027-v1` | 2027-01-01 | 2029-12-31 | Fase teste IBS/CBS |
| `ISS-SUNSET-2032` | 2030-01-01 | 2032-12-31 | Redução ISS |

**Alíquotas IBS/CBS:** seed sandbox 0.1% / 0.9% (valores ilustrativos — substituir por NT oficial).

**Script proposto:** `scripts/seed-legislation-lc214.mjs`

---

## 7. Vigências futuras (agendamento)

Fluxo alteração alíquota com `valid_from` futuro:

```
1. Contador/admin cria tax_rate_entry valid_from = 2027-01-01
2. Gate validado_contador obrigatório
3. Audit log: future_rate_scheduled
4. Em 2027-01-01 00:00 BRT: regra ativa automaticamente (sem deploy)
5. Emissões com competência >= 2027 usam nova alíquota
```

**Proibição:** UPDATE de rate em vigência — criar nova entry + supersede.

---

## 8. Congelamento no snapshot

Cada `tax_snapshot` grava:

```json
{
  "legislation_version": "LC214-2025-v1",
  "legislation_version_id": "uuid",
  "catalog_version_id": "uuid",
  "competence_date": "2027-06-15",
  "resolved_taxes": { ... }
}
```

Permite auditoria retroativa: "qual legislação estava vigente na emissão X?"

---

## 9. Notas Técnicas externas

| Fonte | Monitoramento | Ação |
|-------|---------------|------|
| SEFIN Nacional NT | RSS/manual mensal | Novo `legislation_versions` row |
| Focus NFe changelog | API docs | Atualizar adapter mapping |
| Serpro sandbox | Testes trimestrais | Validar cClassTrib |

**Processo:** PO + contador aprovam seed antes de publish catálogo vinculado.

---

## 10. Coexistência ISS legado

| Competência | Legislação primária | Motor |
|-------------|---------------------|-------|
| < 2027-01-01 | ISS municipal | LegacyIssStrategy |
| 2027–2029 | ISS + transição IBS/CBS | TransitionStrategy |
| >= 2030 | IBS/CBS dominante | Fiscal2026Strategy |

Ver [20-HYBRID-TAX-SCENARIOS.md](./20-HYBRID-TAX-SCENARIOS.md).

---

## 11. Migração desde modelo atual

| Passo | Ação |
|-------|------|
| 1 | CREATE `legislation_versions` + seed LC214 |
| 2 | Backfill: catalog published → FK legislation_version |
| 3 | Estender `municipal_tax_rules.valid_from/to` se nullable |
| 4 | Dual-read: competência + catalog version |
| 5 | Cutover: resolução usa legislation resolver |

Ver [09-DATA-MIGRATION-PLAN.md](./09-DATA-MIGRATION-PLAN.md).

---

## 12. Critérios de aceite

- [ ] Emissão competência 2026 usa legislação ISS — hash P0 inalterado
- [ ] Emissão sandbox 2027 resolve entry transição
- [ ] Snapshot contém `legislation_version` FK
- [ ] Vigência futura ativa sem redeploy
- [ ] TaxRuleNotFound se gap temporal sem regra

---

## 13. Referências

- [07-DER-FUTURO.md](./07-DER-FUTURO.md)
- [adr/002-coexistence-strategy.md](./adr/002-coexistence-strategy.md)
- [17-AUDIT-COMPLIANCE.md](./17-AUDIT-COMPLIANCE.md)
