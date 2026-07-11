# Roteiro UAT — Emissão DAS/DARF (Homologação)

| Campo | Valor |
|-------|--------|
| **Produto** | EXEQ — Guias DAS/DARF |
| **Ambiente** | Homologação (dados simulados — **não** é Receita Federal real) |
| **Versão do roteiro** | 1.0 — 2026-06-26 |
| **Público** | PO / QA / validação de negócio |

---

## Antes de começar

### O que este teste cobre

- Emissão de guia **DAS** e **DARF** pelo **portal web**
- Consulta, filtros, download de **PDF**, registro de **pagamento**
- Pedido de **DAS pelo WhatsApp** (resposta em texto)
- Comportamentos de **proteção** (não duplicar competência, não confundir com NFS-e)

### O que este teste **não** cobre (limitações conhecidas)

- Emissão real na Receita Federal / SERPRO
- Envio do **PDF pelo WhatsApp** (só texto + orientação ao portal)
- Cancelamento, retificação ou vencimento automático da guia
- Conciliação bancária automática de pagamento

### Pré-requisitos do ambiente

Peça ao time técnico confirmar **antes** do UAT:

| # | Item | OK? | Observação |
|---|------|-----|------------|
| P1 | Ambiente subido (`npm run homolog:ready-for-qa` ou equivalente) | ☐ | API `:3002`, Admin `:5173` |
| P2 | `FISCAL_DAS_ENABLED=true` na API | ☐ | Sem isso, menu/API DAS não aparece |
| P3 | `RECEITA_DAS_MOCK=true` (simulador) | ☐ | Homolog padrão — guias são fictícias |
| P4 | Banco migrado + seed (`admin@piloto.local` existe) | ☐ | |
| P5 | Pelo menos **1 prestador** cadastrado no tenant piloto | ☐ | Necessário para emitir |
| P6 | (Só WhatsApp) Evolution + n8n + Redis ativos | ☐ | |
| P7 | (Só WhatsApp) Telefone de teste autorizado no canal | ☐ | Ex.: `+5511973857162` |

### Credenciais padrão homolog

| Campo | Valor |
|-------|--------|
| Portal | http://localhost:5173 |
| Login | `admin@piloto.local` |
| Senha | `changeme` |

### Dados do teste (preencher)

| Campo | Valor |
|-------|--------|
| Testador | |
| Data | |
| Build / branch | |
| Telefone WhatsApp usado | |
| Competência escolhida para DAS (ex. `2026-05`) | |
| Competência escolhida para DARF (ex. `2026-04`) | |

---

## Bloco A — Portal: acesso e navegação

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| A01 | Abrir http://localhost:5173/login | Tela de login EXEQ aparece | ☐ | ☐ | |
| A02 | Entrar com `admin@piloto.local` / `changeme` | Redireciona para o Dashboard | ☐ | ☐ | |
| A03 | No menu lateral, abrir grupo **FISCAL** | Accordion expande | ☐ | ☐ | |
| A04 | Clicar em **Guias DAS/DARF** | Página "Guias DAS / DARF" abre | ☐ | ☐ | |
| A05 | Voltar ao Dashboard e clicar no atalho de guias DAS (se existir) | Chega na mesma listagem | ☐ | ☐ | |
| A06 | (Opcional mobile) Reduzir janela ou usar celular, abrir menu **Menu** | Sidebar abre e link DAS fica visível | ☐ | ☐ | |
| A07 | (Acessibilidade) Pressionar **Tab** na primeira carga | Link "Ir para conteudo principal" recebe foco | ☐ | ☐ | |

---

## Bloco B — Portal: emitir guia DAS

Use uma **competência nova** que ainda não tenha guia (ex. mês que nunca foi emitido neste ambiente).

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| B01 | Na listagem, clicar **Emitir guia** | Formulário de emissão abre | ☐ | ☐ | |
| B02 | Tipo = **DAS** | Campo visível e selecionado | ☐ | ☐ | |
| B03 | Selecionar **prestador** (primeiro da lista) | Prestador selecionado | ☐ | ☐ | |
| B04 | Competência = mês escolhido (ex. `2026-05`) | Campo preenchido | ☐ | ☐ | |
| B05 | Clicar **Emitir** | Em até ~20s abre a tela de **detalhe** da guia | ☐ | ☐ | |
| B06 | Conferir status na tela | **Disponivel** (badge verde/neutro) | ☐ | ☐ | |
| B07 | Conferir valores | Principal, multa, juros e **Total** em R$ (> 0) | ☐ | ☐ | |
| B08 | Conferir vencimento | Data de vencimento preenchida | ☐ | ☐ | |
| B09 | Conferir linha digitável | Sequência longa de números visível | ☐ | ☐ | |
| B10 | Conferir PIX copia e cola | Código PIX visível | ☐ | ☐ | |
| B11 | Clicar em copiar linha / PIX (se houver botão) | Mensagem de "copiado" ou clipboard funciona | ☐ | ☐ | |
| B12 | Voltar à listagem | A guia recém-criada aparece na tabela | ☐ | ☐ | |

**Anotar ID da guia DAS:** `________________________________`

---

## Bloco C — Portal: PDF da guia DAS

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| C01 | Na tela de detalhe da guia DAS, clicar **Baixar PDF** | Download inicia | ☐ | ☐ | |
| C02 | Abrir o arquivo baixado | PDF abre **sem** erro "Falha ao carregar documento" | ☐ | ☐ | |
| C03 | Conferir nome do arquivo | Algo como `guia-das-AAAA-MM.pdf` | ☐ | ☐ | |

---

## Bloco D — Portal: proteção contra duplicata (DAS)

Use a **mesma competência** do Bloco B.

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| D01 | Listagem → **Emitir guia** → mesmo prestador, mesmo mês DAS | Formulário preenchido | ☐ | ☐ | |
| D02 | Clicar **Emitir** | Sistema **não** cria segunda guia; mostra erro ou redireciona para guia existente | ☐ | ☐ | |
| D03 | Mensagem compreensível | Indica que já existe guia para aquela competência | ☐ | ☐ | |

---

## Bloco E — Portal: emitir guia DARF

Use competência **diferente** da usada no DAS.

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| E01 | **Emitir guia** → tipo **DARF** | Campos extras aparecem (código receita, período) | ☐ | ☐ | |
| E02 | Preencher prestador + competência + **código receita** (ex. `0561`) | Campos aceitos | ☐ | ☐ | |
| E03 | Clicar **Emitir** | Detalhe abre com status **Disponivel** | ☐ | ☐ | |
| E04 | Conferir tipo no título | Mostra **DARF** e competência | ☐ | ☐ | |
| E05 | Baixar PDF | PDF abre normalmente | ☐ | ☐ | |

**Anotar ID da guia DARF:** `________________________________`

---

## Bloco F — Portal: filtros e listagem

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| F01 | Filtro status = **Disponivel** → Aplicar | Lista só guias disponíveis | ☐ | ☐ | |
| F02 | Filtro tipo = **DAS** → Aplicar | Lista só DAS | ☐ | ☐ | |
| F03 | Filtro tipo = **DARF** → Aplicar | Lista só DARF | ☐ | ☐ | |
| F04 | Filtro competência = mês da guia DAS | Aparece a guia do Bloco B | ☐ | ☐ | |
| F05 | Limpar filtros / **Todos** | Lista ampla retorna | ☐ | ☐ | |
| F06 | Clicar no link da guia na tabela | Abre detalhe correto | ☐ | ☐ | |
| F07 | Se houver **Carregar mais** | Próxima página carrega sem erro | ☐ | ☐ | |

---

## Bloco G — Portal: registrar pagamento

Use a guia DAS do Bloco B (ainda **Disponivel**).

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| G01 | Na tela de detalhe, localizar formulário **Registrar pagamento** | Formulário visível | ☐ | ☐ | |
| G02 | Valor = total da guia (ou valor de teste > 0) | Campo aceito | ☐ | ☐ | |
| G03 | Data = hoje | Campo aceito | ☐ | ☐ | |
| G04 | Meio = **PIX** | Selecionado | ☐ | ☐ | |
| G05 | Confirmar / Salvar pagamento | Sucesso sem erro | ☐ | ☐ | |
| G06 | Status da guia | Muda para **Pago** | ☐ | ☐ | |
| G07 | Histórico de pagamentos | Novo registro listado com valor e data | ☐ | ☐ | |
| G08 | Na listagem, filtrar status **Pago** | Guia aparece | ☐ | ☐ | |
| G09 | Tentar registrar segundo pagamento na mesma guia | Comportamento definido (bloqueia ou permite conforme regra) — anotar | ☐ | ☐ | |

---

## Bloco H — Portal: regressão rápida NFS-e / Cobranças

Garantir que DAS não quebrou o restante do portal.

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| H01 | Menu → **Emissões** | Lista NFS-e abre (não tela branca) | ☐ | ☐ | |
| H02 | Menu → **Cobranças** | Lista cobranças abre | ☐ | ☐ | |
| H03 | Dashboard | Carrega sem erro visível | ☐ | ☐ | |

---

## Bloco I — WhatsApp: emitir DAS

**Pré-requisito:** canal homolog ativo + telefone autorizado.

Sugestão: usar competência **nova** (ex. `2026-07`) para não colidir com o portal.

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| I01 | Enviar: `Quero emitir o DAS competencia 07/2026` | Resposta em até ~1–2 min | ☐ | ☐ | |
| I02 | Ler resposta | Contém **Valor** e **Linha digitavel** | ☐ | ☐ | |
| I03 | Ler resposta | Contém orientação ao **portal** (link ou menção) | ☐ | ☐ | |
| I04 | Verificar se **não** iniciou fluxo de NFS-e | Resposta fala de guia/DAS, não pede tomador de nota | ☐ | ☐ | |
| I05 | No portal, listar guias DAS competência `2026-07` | Guia criada pelo WhatsApp aparece | ☐ | ☐ | |
| I06 | Enviar **a mesma mensagem** de novo | Resposta informa que **já existe guia** (não duplica) | ☐ | ☐ | |
| I07 | Enviar: `Gerar guia DAS maio 2026` (variação de texto) | Sistema entende e responde (nova competência ou existente) | ☐ | ☐ | |

### Variações de linguagem (opcional — marcar as que passaram)

| Mensagem enviada | OK | Obs |
|------------------|-----|-----|
| `DAS de junho 2026` | ☐ | |
| `Emitir DAS 06/2026` | ☐ | |
| `Preciso do DAS competência 2026-06` | ☐ | |

---

## Bloco J — WhatsApp: DARF e mensagens ambíguas

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| J01 | Enviar: `Quero emitir DARF competencia 05/2026` **sem** código receita | Sistema pede **código da receita** ou orienta como informar | ☐ | ☐ | |
| J02 | Enviar: `DARF codigo 0561 competencia 05/2026` | Guia DARF gerada; resposta com valor e linha | ☐ | ☐ | |
| J03 | Enviar: `Quero emitir nota fiscal` (NFS-e) | Fluxo de **NFS-e**, não DAS | ☐ | ☐ | |
| J04 | Enviar: `ajuda` ou `help` durante conversa | Mensagem de ajuda (não erro genérico) | ☐ | ☐ | |

---

## Bloco K — WhatsApp: limitações esperadas (não é bug)

Marcar como **OK** se o comportamento abaixo for confirmado (são limitações do MVP).

| ID | Verificação | Comportamento esperado | Confirmado |
|----|-------------|------------------------|------------|
| K01 | PDF no WhatsApp | **Não** recebe arquivo PDF; só texto | ☐ |
| K02 | Valor na Receita real | Valores são do **simulador**, não oficiais | ☐ |
| K03 | Pagamento pelo WhatsApp | **Não** registra pagamento; só no portal | ☐ |

---

## Bloco L — Cenários negativos (portal)

| ID | Passo | Resultado esperado | OK | Falha | Obs |
|----|-------|-------------------|----|-------|-----|
| L01 | Emitir DARF **sem** código receita no formulário | Erro de validação claro | ☐ | ☐ | |
| L02 | Emitir sem selecionar prestador | Não emite; mensagem de erro | ☐ | ☐ | |
| L03 | Abrir URL de guia inexistente `/das/guias/00000000-0000-0000-0000-000000000000` | "Guia não encontrada" ou equivalente | ☐ | ☐ | |
| L04 | Sair do portal e abrir detalhe sem login | Redireciona para login | ☐ | ☐ | |

---

## Resumo de execução

| Bloco | Descrição | Total casos | Passou | Falhou | N/A |
|-------|-----------|-------------|--------|--------|-----|
| A | Acesso e navegação | 7 | | | |
| B | Emitir DAS | 12 | | | |
| C | PDF DAS | 3 | | | |
| D | Duplicata DAS | 3 | | | |
| E | Emitir DARF | 5 | | | |
| F | Filtros | 7 | | | |
| G | Pagamento | 9 | | | |
| H | Regressão portal | 3 | | | |
| I | WhatsApp DAS | 7+ | | | |
| J | WhatsApp DARF / ambíguo | 4 | | | |
| K | Limitações MVP | 3 | | | |
| L | Negativos portal | 4 | | | |

---

## Defeitos encontrados

| # | ID caso | Descrição | Severidade (Alta/Média/Baixa) | Print / evidência |
|---|---------|-----------|-------------------------------|-------------------|
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |

---

## Critérios de aprovação UAT (homolog)

O UAT é **aprovado** se:

- [ ] Todos os casos **Alta** dos blocos B, C, D, G e I passaram
- [ ] PDF abre corretamente em pelo menos 1 guia DAS e 1 DARF
- [ ] Duplicata de competência bloqueada (portal e WhatsApp)
- [ ] WhatsApp não confunde DAS com NFS-e no caso J03
- [ ] Nenhum defeito **Alta** aberto sem plano de correção

---

## Assinaturas

| Papel | Nome | Data | Aprovado? |
|-------|------|------|-----------|
| PO | | | ☐ Sim ☐ Não |
| QA | | | ☐ Sim ☐ Não |
| Tech Lead | | | ☐ Ciente |

---

## Referência técnica (time de fábrica)

```powershell
# Subir ambiente completo
npm run homolog:ready-for-qa

# Testes automatizados (API + portal)
npm run test:merge-das-fase7

# Gate gateway HTTP (opcional)
npm run receita:mock:gateway
npm run homolog:das:receita-gate
```

Documentação relacionada: `docs/MERGE_DAS_DECISOES_TL.md`
