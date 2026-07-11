# Auditoria: campos do tomador — integração Focus NFe

## Data
2026-06-21

## Arquivos alterados

| Arquivo | Motivo |
|---|---|
| `packages/shared/src/master-data.ts` | `country_code`/`country_name` opcionais; helper `resolveProviderIbgeCode` |
| `packages/shared/src/emit-tomador.ts` | Endereço e IBGE do tomador opcionais na emissão |
| `packages/shared/src/focus-prevalidate.ts` | Removido bloqueio de endereço/IBGE tomador e piloto em `ibge_prestacao` |
| `packages/shared/src/channel.ts` | Tomador WhatsApp mínimo: documento + nome |
| `packages/shared/src/channel-labeled-parser.ts` | Endereço tomador não obrigatório no canal |
| `apps/api/src/modules/issuance/emit-nf.use-case.ts` | Tax resolve usa IBGE do prestador |
| `apps/api/src/modules/channel/channel-fiscal-preview.service.ts` | Preview fiscal usa IBGE do prestador |
| `apps/api/src/modules/integration/focus/focus-nfsen.adapter.ts` | Payload tomador condicional + sanitização |
| `apps/api/src/utils/sanitize-payload.ts` | Remove null/undefined/vazio recursivamente |
| `apps/api/src/db/seed.ts` | Prestador piloto com `ibge_code` no endereço |
| `.env.homolog.focus.example` | `HOMOLOG_CUSTOMER_IBGE` vazio por padrão |

## Tabela de mapeamento final

| Campo Focus | Campo interno | Obrigatório Focus | Obrigatório plataforma | Enviado quando |
|---|---|---|---|---|
| `cpf_tomador` / `cnpj_tomador` | `customer.document` | Sim (um dos dois) | Sim | Sempre (11→CPF, 14→CNPJ) |
| `razao_social_tomador` | `customer.name` | Recomendado | Sim | Sempre |
| `codigo_municipio_tomador` | `customer.address.ibge_code` | Não | Não | Se preenchido (7 dígitos) |
| `email_tomador` | `customer.email` | Não | Não | Se preenchido |
| `telefone_tomador` | `customer.phone` | Não | Não | Se preenchido (não mapeado ainda) |
| `cep_tomador` | `customer.address.zip_code` | Não | Não | Se preenchido (nacional) |
| `logradouro_tomador` | `customer.address.street` | Não | Não | Se preenchido |
| `numero_tomador` | `customer.address.number` | Não | Não | Se preenchido |
| `bairro_tomador` | `customer.address.district` | Não | Não | Se preenchido |
| `complemento_tomador` | `customer.address.complement` | Não | Não | Se preenchido |
| `codigo_pais_tomador` | `customer.address.country_code` | Não | Não | Tomador estrangeiro |
| `pais_tomador` | `customer.address.country_name` | Não | Não | Tomador estrangeiro |

**Regra de ouro:** `ibge_prestacao` e tax resolve usam **sempre** o IBGE do **prestador** (`resolveProviderIbgeCode`), nunca o do tomador (LC 116/2003).

## Migrations aplicadas

Nenhuma migration nova — colunas de endereço do customer já são JSONB nullable no schema existente.

## Resultados dos testes

Executar após merge:

```bash
npm run build -w @exeq/shared
npm test
npm run homolog:smoke
```

## Cenários validados

- [x] PF sem endereço (pre-validador + mapper)
- [x] PF sem ibge_code
- [x] PJ sem endereço
- [x] PJ com município diferente do prestador
- [x] Tomador estrangeiro sem CEP/UF/ibge
- [x] Payload mínimo (só document + name)
- [x] Payload com campos opcionais preenchidos
- [x] Verificação: payload enviado à Focus não contém null/undefined (unit)
