#!/usr/bin/env node
/**
 * Fixtures válidas para testes homolog (WhatsApp, n8n E2E, Focus Nacional).
 *
 * Uso:
 *   node scripts/homolog-test-fixtures.mjs
 *   node scripts/homolog-test-fixtures.mjs --json
 */
import {
  DEFAULT_HOMOLOG_TOMADOR_CNPJ,
  DEFAULT_HOMOLOG_TOMADOR_RF_ADDRESS,
  resolveHomologCustomerAddress,
} from "./homolog-tomador-rf.mjs";

const ATIBAIA_IBGE = "3504107";
const PRESTADOR_CNPJ = (process.env.HOMOLOG_PROVIDER_CNPJ ?? "37229907000137").replace(/\D/g, "");
const tomadorAddr = resolveHomologCustomerAddress(process.env);

export const HOMOLOG_TEST_FIXTURES = {
  prestador: {
    cnpj: PRESTADOR_CNPJ,
    cnpj_formatado: "37.229.907/0001-37",
    municipio_prestacao_ibge: ATIBAIA_IBGE,
    municipio_prestacao_nome: "Atibaia",
    service_code: "1.01",
    service_description: "Analise e desenvolvimento de sistemas",
  },
  tomador: {
    cnpj: DEFAULT_HOMOLOG_TOMADOR_CNPJ,
    cnpj_formatado: "11.444.777/0001-61",
    nome: process.env.HOMOLOG_CUSTOMER_NAME ?? "Tomador Homologacao PJ",
    endereco: tomadorAddr,
    municipio_nome: "Jardinópolis",
  },
  valores: {
    homolog_padrao_reais: "1,00",
    homolog_padrao_centavos: 100,
    po_exemplo_reais: "150,00",
    po_exemplo_centavos: 15000,
    po_lote_reais: "1.234,00",
    po_lote_centavos: 123400,
  },
  datas: {
    competencia_e2e: "01/06/2026",
    competencia_hoje: new Date().toLocaleDateString("pt-BR"),
    competencia_iso_hoje: new Date().toISOString().slice(0, 10),
  },
  portal_contador: {
    email: process.env.SEED_ACCOUNTANT_EMAIL ?? "contador@piloto.local",
    password: process.env.SEED_ACCOUNTANT_PASSWORD ?? "changeme",
    admin_url_path: "/accountant",
    flags: ["FEATURE_ACCOUNTANT_PORTAL", "FEATURE_PREVIEW_TAX"],
  },
};

function buildV11aMessage({
  tomadorNome = HOMOLOG_TEST_FIXTURES.tomador.nome,
  documento = HOMOLOG_TEST_FIXTURES.tomador.cnpj,
  valor = HOMOLOG_TEST_FIXTURES.valores.po_exemplo_reais,
  descricao = "Consultoria em tecnologia da informacao",
  data = HOMOLOG_TEST_FIXTURES.datas.competencia_iso_hoje.split("-").reverse().join("/"),
  serviceCode = HOMOLOG_TEST_FIXTURES.prestador.service_code,
  ibgePrestacao = ATIBAIA_IBGE,
  addr = tomadorAddr,
} = {}) {
  return [
    `Tomador: ${tomadorNome}`,
    `Documento: ${documento}`,
    `Valor: R$ ${valor}`,
    `Descricao: ${descricao}`,
    `Data: ${data}`,
    `Codigo do servico: ${serviceCode}`,
    `Codigo do municipio da prestacao: ${ibgePrestacao}`,
    `Logradouro do tomador: ${addr.street}`,
    `Numero do tomador: ${addr.number}`,
    `Bairro do tomador: ${addr.district}`,
    `Cep do tomador: ${addr.zip_code}`,
    `Codigo do municipio do tomador: ${addr.ibge_code}`,
  ].join("\n");
}

function buildNaturalMessage({
  valor = HOMOLOG_TEST_FIXTURES.valores.po_lote_reais,
  cidade = "Atibaia",
  servico = "desenvolvimento de software",
  tomadorDoc = HOMOLOG_TEST_FIXTURES.tomador.cnpj_formatado,
  tomadorNome = HOMOLOG_TEST_FIXTURES.tomador.nome,
} = {}) {
  return [
    "olá",
    "quero emitir uma nf",
    `tomador ${tomadorNome} cnpj ${tomadorDoc}`,
    `valor ${valor}`,
    `cidade ${cidade}`,
    `serviço ${servico}`,
    `data ${HOMOLOG_TEST_FIXTURES.datas.competencia_iso_hoje.split("-").reverse().join("/")}`,
  ].join("\n");
}

function buildIncompleteMessage() {
  return [
    "quero emitir uma nf",
    "valor 1.234,00",
    "cidade Atibaia",
    "serviço desenvolvimento de software",
  ].join("\n");
}

export const WHATSAPP_MESSAGES = {
  v11a_completo_focus: buildV11aMessage(),
  v11a_valor_minimo: buildV11aMessage({
    valor: HOMOLOG_TEST_FIXTURES.valores.homolog_padrao_reais,
    descricao: "E2E n8n Focus Atibaia",
    data: HOMOLOG_TEST_FIXTURES.datas.competencia_e2e,
  }),
  natural_com_tomador: buildNaturalMessage(),
  incompleto_sem_tomador: buildIncompleteMessage(),
  confirmar: "CONFIRMAR",
  cancelar: "CANCELAR",
};

export const ENV_LOCAL_SNIPPET = `# Copiar para .env.local (ajuste se necessário)
HOMOLOG_TENANT_SLUG=piloto-sp
HOMOLOG_PROVIDER_CNPJ=${PRESTADOR_CNPJ}
HOMOLOG_PROVIDER_LEGAL_NAME=RICARDO VICTORIANO BARRETO
HOMOLOG_PROVIDER_MUNICIPAL_REGISTRATION=12345
HOMOLOG_PROVIDER_TAX_REGIME=simples_nacional
HOMOLOG_CUSTOMER_DOCUMENT=${DEFAULT_HOMOLOG_TOMADOR_CNPJ}
HOMOLOG_CUSTOMER_NAME=${HOMOLOG_TEST_FIXTURES.tomador.nome}
HOMOLOG_CUSTOMER_IBGE=${tomadorAddr.ibge_code}
HOMOLOG_CUSTOMER_STREET=${tomadorAddr.street}
HOMOLOG_CUSTOMER_NUMBER=${tomadorAddr.number}
HOMOLOG_CUSTOMER_DISTRICT=${tomadorAddr.district}
HOMOLOG_CUSTOMER_ZIP=${tomadorAddr.zip_code}
HOMOLOG_CUSTOMER_STATE=${tomadorAddr.state}
HOMOLOG_SERVICE_CODE=1.01
HOMOLOG_SERVICE_DESCRIPTION=Analise e desenvolvimento de sistemas
HOMOLOG_TEST_AMOUNT_CENTS=100
PORT=3002
`;

export const TEST_COMMANDS = [
  "npm run homolog:ready-for-prod",
  "npm run channel:up",
  "npm run channel:import-workflow",
  "npm run homolog:focus:ensure-data",
  "npm run homolog:n8n:e2e",
  "npm run homolog:channel:gate",
  "npm test",
];

function printHuman() {
  console.log("=== FIXTURES HOMOLOG — dados válidos ===\n");

  console.log("## Prestador (Atibaia / Focus Nacional)");
  console.log(`CNPJ: ${PRESTADOR_CNPJ} (37.229.907/0001-37)`);
  console.log(`IBGE prestação: ${ATIBAIA_IBGE} (Atibaia)`);
  console.log(`Serviço: 1.01 — Análise e desenvolvimento de sistemas\n`);

  console.log("## Tomador padrão (cadastro RF / evita E0240)");
  console.log(`CNPJ: ${DEFAULT_HOMOLOG_TOMADOR_CNPJ} (11.444.777/0001-61)`);
  console.log(`Nome: ${HOMOLOG_TEST_FIXTURES.tomador.nome}`);
  console.log(
    `Endereço: ${tomadorAddr.street}, ${tomadorAddr.number} — ${tomadorAddr.district}`,
  );
  console.log(
    `CEP ${tomadorAddr.zip_code} × IBGE ${tomadorAddr.ibge_code} (Jardinópolis/SP)\n`,
  );

  console.log("## WhatsApp — mensagem V11A completa (copiar e colar)");
  console.log("---");
  console.log(WHATSAPP_MESSAGES.v11a_completo_focus);
  console.log("---");
  console.log(`Confirmação: ${WHATSAPP_MESSAGES.confirmar}\n`);

  console.log("## WhatsApp — linguagem natural (com tomador explícito)");
  console.log("---");
  console.log(WHATSAPP_MESSAGES.natural_com_tomador);
  console.log("---");
  console.log(`Confirmação: ${WHATSAPP_MESSAGES.confirmar}\n`);

  console.log("## WhatsApp — teste negativo (NÃO deve emitir)");
  console.log("Sem tomador/documento — bot deve pedir dados antes de confirmar:");
  console.log("---");
  console.log(WHATSAPP_MESSAGES.incompleto_sem_tomador);
  console.log("---\n");

  console.log("## .env.local sugerido");
  console.log(ENV_LOCAL_SNIPPET);

  console.log("## Sequência de comandos");
  for (const cmd of TEST_COMMANDS) console.log(`  ${cmd}`);
  console.log("");
}

const asJson = process.argv.includes("--json");
if (asJson) {
  console.log(
    JSON.stringify(
      {
        fixtures: HOMOLOG_TEST_FIXTURES,
        whatsapp: WHATSAPP_MESSAGES,
        env_local_snippet: ENV_LOCAL_SNIPPET,
        commands: TEST_COMMANDS,
      },
      null,
      2,
    ),
  );
} else if (process.argv[1]?.includes("homolog-test-fixtures")) {
  printHuman();
}
