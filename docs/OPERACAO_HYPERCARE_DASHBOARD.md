# Operação — Dashboard Hypercare

| Campo | Valor |
|-------|-------|
| **Público** | Operador / tenant_admin |
| **Sprint** | Release 20 (hypercare DX) |
| **Portal** | Admin → Dashboard (`data-testid="dashboard-hypercare"`) |

---

## Visão geral

O dashboard hypercare consolida alertas operacionais do tenant piloto: emissões com falha, fila, webhooks de cobrança e cobranças pendentes. Use como ponto de partida no turno diário de operação.

---

## Portal admin

1. Login: `admin@piloto.local` / `changeme`
2. Abra **Dashboard** — seção **Hypercare** (`dashboard-hypercare`)
3. Clique nos cards de alerta para abrir listas filtradas (emissões failed, webhooks, cobranças)

KPIs adicionais: total de emissões, breakdown por status, cobranças dos últimos 7 dias.

---

## Scripts CLI

### Relatório diário

```powershell
cd exeq-nfse-core
$env:API_URL = "http://localhost:3002"
npm run hypercare:report
```

Com arquivo de evidência:

```powershell
npm run hypercare:report -- --out docs/evidencias/HYPERCARE_2026-06-21.md
```

Alerta CI (falha se houver issues/webhooks failed):

```powershell
npm run hypercare:report -- --fail-on-alert
```

Threshold produção (Sprint 20):

```powershell
$env:HYPERCARE_MAX_WEBHOOKS_FAILED = "5"
npm run hypercare:report -- --fail-on-threshold
```

### Export CSV webhooks failed

```powershell
npm run hypercare:export-webhooks
```

Gera CSV com colunas `id,status` filtrando `status=failed`.

---

## APIs relacionadas

| Endpoint | Uso |
|----------|-----|
| `GET /v1/ops/summary` | KPIs + alertas (dashboard) |
| `GET /v1/ops/alerts` | Somente alertas hypercare |
| `GET /v1/ops/channel/sessions` | Sessões WhatsApp recentes |
| `GET /v1/ops/channel/notifications` | Notificações canal recentes |

---

## Homolog sandbox (cobranças)

Na tela de detalhe da cobrança, o hint `charge-sandbox-homolog-hint` alerta quando a URL é mock/sandbox (`sandbox.exeq.local`).

---

## Testes automatizados

```powershell
npm run test:sprint20
```
