# [RFC-0020] Entregável #13 — Portal do Contador (RBAC)

**Status:** Rascunho para revisão  
**Flag:** `FEATURE_ACCOUNTANT_PORTAL` (default `false`)  
**Baseline RBAC:** role `accountant` já existe em `0001_init.sql`

---

## 1. Contexto

O contador é gate obrigatório na publicação de catálogo fiscal (`validado_contador` em `publish-governance.ts`). Hoje:

- Role `accountant` existe no banco
- Pode emitir NFS-e (`EMIT_ROLES`) mas **não** publicar catálogo (`ADMIN_ROLES` = só `tenant_admin`)
- **Não há UI dedicada** no Admin SPA para workflow contábil

---

## 2. Objetivos do portal

1. Workflow RBAC isolado: contador valida regras **sem** acesso a credenciais/vault
2. Assinatura digital do gate `validado_contador` com trilha auditável
3. Visualização read-only de catálogo draft + diff vs published
4. Aprovação/rejeição com comentário antes de publicação pelo admin

---

## 3. Modelo RBAC proposto

### 3.1 Matriz de permissões

| Ação | tenant_admin | operator | accountant | readonly |
|------|:------------:|:--------:|:----------:|:--------:|
| Ver catálogo draft | ✅ | ✅ | ✅ | ✅ |
| Importar CSV regras | ✅ | ✅ | ❌ | ❌ |
| Marcar gate `csv_validated` | ✅ | ❌ | ✅ | ❌ |
| Marcar gate `rules_reviewed` | ✅ | ❌ | ✅ | ❌ |
| Marcar gate `validado_contador` | ❌ | ❌ | ✅ | ❌ |
| Marcar gate `terms_accepted` | ✅ | ❌ | ❌ | ❌ |
| Publicar catálogo | ✅ | ❌ | ❌ | ❌ |
| Emitir NFS-e | ✅ | ✅ | ✅ | ❌ |
| Ver emissões | ✅ | ✅ | ✅ | ✅ |
| Ver/editar vault Focus | ✅ | ❌ | ❌ | ❌ |
| Gerenciar usuários | ✅ | ❌ | ❌ | ❌ |

**Arquivo atual:** `apps/api/src/plugins/rbac.ts`

### 3.2 Novas constantes propostas

```typescript
export const CATALOG_REVIEW_ROLES = ["tenant_admin", "accountant"] as const;
export const CATALOG_SIGN_ROLES = ["accountant"] as const;
export const CATALOG_PUBLISH_ROLES = ["tenant_admin"] as const;
```

---

## 4. Arquitetura

```mermaid
flowchart TB
    subgraph AdminSPA["Admin SPA"]
        AP[Accountant Portal]
        CA[Catalog Admin - tenant_admin]
    end

    subgraph API["Core API"]
        CR[catalog-review.routes]
        CA_SVC[catalog.service]
        APP[approval.service]
        AUD[audit_log]
    end

    subgraph DB["PostgreSQL"]
        TC[tax_rule_catalogs]
        TA[tax_catalog_approvals]
        PH[publish_history]
    end

    AP --> CR
    CA --> CA_SVC
    CR --> APP
    APP --> TA
    APP --> AUD
    CA_SVC --> TC
    CA_SVC --> PH
```

---

## 5. Fluxo de aprovação contador

```
1. Admin importa CSV → catálogo status = draft
2. Contador acessa /accountant/catalog/:id/review
3. Contador revisa regras (filtro IBGE, alíquota, serviço)
4. Contador marca gates:
   - csv_validated (se CSV ok)
   - rules_reviewed
   - validado_contador (+ assinatura)
5. INSERT tax_catalog_approvals (user_id, gate_id, signature_ref, approved_at)
6. Admin vê checklist completo → publica
7. Evento CatalogPublished + publish_history
```

### 5.1 Assinatura contador

| Campo | Descrição |
|-------|-----------|
| `signature_ref` | Hash SHA-256(user_id + catalog_id + timestamp + checklist state) |
| `approved_at` | TIMESTAMPTZ UTC |
| `comment` | Texto opcional (rejeição motivo) |

**Compliance:** trilha imutável em `tax_catalog_approvals` (INSERT only).

---

## 6. UI proposta (Admin SPA)

**Rota:** `/accountant/*` (lazy load, guard role `accountant`)

| Tela | Funcionalidade |
|------|----------------|
| Dashboard contador | Catálogos pendentes revisão |
| Revisão catálogo | Tabela regras + diff vs published |
| Detalhe regra | IBGE, CNAE, alíquota ISS, vigência |
| Assinar validação | Botão "Validar como contador" → modal confirmação |
| Histórico | publish_history + approvals timeline |
| Emissões (read-only) | Lista nf_issue status |

**Restrição:** menu lateral contador **não exibe** vault, usuários, billing config.

---

## 7. API endpoints propostos

| Método | Path | Role | Descrição |
|--------|------|------|-----------|
| GET | `/v1/fiscal/catalogs/pending-review` | accountant | Drafts aguardando |
| GET | `/v1/fiscal/catalogs/:id/diff` | accountant | Diff vs published |
| POST | `/v1/fiscal/catalogs/:id/approvals` | accountant | Registrar gate |
| DELETE | `/v1/fiscal/catalogs/:id/approvals/:gate` | tenant_admin | Reverter gate (audit) |
| GET | `/v1/fiscal/catalogs/:id/approvals` | CATALOG_REVIEW | Timeline |

---

## 8. Schema proposto

Ver [07-DER-FUTURO.md](./07-DER-FUTURO.md) — tabela `tax_catalog_approvals`:

```sql
CREATE TABLE exeq_core.tax_catalog_approvals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_id UUID NOT NULL REFERENCES exeq_core.tax_rule_catalogs(id),
  gate_id VARCHAR(64) NOT NULL,
  approver_user_id UUID NOT NULL REFERENCES exeq_core.users(id),
  approved_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  signature_ref CHAR(64) NOT NULL,
  comment TEXT,
  UNIQUE (catalog_id, gate_id)
);
```

---

## 9. Integração publish-governance existente

Transição de `publish_checklist JSONB` boolean → approvals table:

| Fase | Comportamento |
|------|---------------|
| Dual | Checklist JSONB sync from approvals (compat) |
| Cutover | Publish lê só approvals; JSONB deprecated |

**Arquivo:** `packages/shared/src/publish-governance.ts` — manter `PUBLISH_GATE_IDS` como source of truth.

---

## 10. Segurança

- Contador **nunca** recebe `tenant_admin` implicitamente
- Sessão JWT inclui `roles[]`; guard no frontend **e** backend
- Rate limit approvals: 10/min por user
- Log toda ação em `audit_log` action=`catalog_gate_approved`

---

## 11. Rollout

| Sprint | Entrega |
|--------|---------|
| 0 | Schema approvals + API POST approvals |
| 1 | UI revisão catálogo contador |
| 2 | Diff view + timeline |
| 3 | Ativar `FEATURE_ACCOUNTANT_PORTAL` piloto |

---

## 12. Critérios de aceite

- [ ] Contador marca `validado_contador`; admin consegue publicar
- [ ] Contador **não** acessa `/v1/platform/secrets` (403)
- [ ] Operator **não** marca gates contábeis (403)
- [ ] Assinatura registrada em audit_log + approvals
- [ ] E2E: import CSV → contador valida → admin publica → emissão usa catálogo novo

---

## 13. Referências

- `apps/api/src/plugins/rbac.ts`
- `packages/shared/src/publish-governance.ts`
- `apps/api/src/db/migrations/0001_init.sql` (roles seed)
- [17-AUDIT-COMPLIANCE.md](./17-AUDIT-COMPLIANCE.md)
