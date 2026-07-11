# [RFC-0020] Entregável #12 — Provider Abstraction (Evolução)

**Status:** Parcial — base `INfseProvider` existente

---

## Estado atual

Interface em `apps/api/src/modules/integration/nfse/nfse-provider.types.ts`:

| Método RFC | Método atual | Status |
|------------|--------------|--------|
| `issue()` | `submit()` | Equivalente |
| `cancel()` | `cancel()` | Atende |
| `query()` | `consult()` | Equivalente |
| `preview()` | — | **Ausente** |
| `validate()` | — | **Ausente** |

---

## Evolução proposta: `IFiscalProvider`

```typescript
interface IFiscalProvider {
  readonly kind: FiscalProviderKind;
  issue(ref, payload, credentials): Promise<IssueResult>;
  cancel(ref, reason, credentials): Promise<CancelResult>;
  query(ref, credentials): Promise<QueryResult>;
  preview(payload, credentials): Promise<PreviewResult>;  // NOVO
  validate(payload, credentials): Promise<ValidationResult>;  // NOVO
}
```

`INfseProvider` extends ou wraps `IFiscalProvider` durante transição.

---

## Registro plugável

Tabela `provider_registry` (tenant_id, kind, config JSONB, priority).

Factory resolve: `tenant + ibge_destino → provider[]` com fallback chain.

---

## Mocks CI

| Mock | Uso |
|------|-----|
| `MockFocusProvider` | Existe via `FOCUS_MOCK` |
| `MockBethaProvider` | Existe |
| `MockFiscal2026Provider` | **Criar** — respostas IBS sandbox |

Referência: [BETHA_PROVIDER_ARCHITECTURE.md](../BETHA_PROVIDER_ARCHITECTURE.md)
