import { describe, expect, it } from "vitest";
import type { NFSeWizardForm } from "../src/lib/nfse-wizard-form.js";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
} from "../src/lib/pessoas-form.js";
import { defaultServicoFormFields } from "../src/lib/servico-form.js";
import { defaultTomadorFields } from "../src/lib/tomador-form.js";
import { defaultValoresFormFields } from "../src/lib/valores-form.js";
import {
  buildPessoasSummaryLines,
  buildServicoSummaryLines,
  buildValoresSummaryLines,
} from "../src/components/molecules/EmitirTab/EmitirTab.js";

const labels = {
  providerLabel: "Prestador Homolog",
  customerLabel: "Cliente Homolog",
  serviceLabel: "1.01 — Analise",
  municipioLabel: "Atibaia",
};

function baseForm(overrides?: Partial<NFSeWizardForm>): NFSeWizardForm {
  return {
    provider_id: "p1",
    customer_id: "c1",
    service_id: "s1",
    ibge_code: "3504107",
    competence_date: "2026-07-01",
    amount_display: "150,00",
    description: "Consultoria em tecnologia",
    fiscal_profile_name: "",
    tomador: defaultTomadorFields(),
    tomador_person: defaultTomadorPersonFields(),
    intermediario: defaultIntermediarioFields(),
    servico: defaultServicoFormFields(),
    valores: defaultValoresFormFields(),
    ...overrides,
  };
}

describe("buildPessoasSummaryLines", () => {
  it("inclui competencia, prestador e tomador cadastrado", () => {
    const lines = buildPessoasSummaryLines(baseForm(), labels);
    expect(lines.find((l) => l.label === "Competência")?.value).toBe("2026-07-01");
    expect(lines.find((l) => l.label === "Prestador")?.value).toBe("Prestador Homolog");
    expect(lines.find((l) => l.label === "Tomador (cadastro)")?.value).toBe("Cliente Homolog");
  });

  it("inclui tomador avulso quando documento informado", () => {
    const form = baseForm({
      tomador_person: {
        ...defaultTomadorPersonFields(),
        tomador_location: "brasil",
        tomador_document: "11444777000161",
        tomador_name: "Avulso LTDA",
      },
    });
    const lines = buildPessoasSummaryLines(form, labels);
    expect(lines.find((l) => l.label === "Tomador avulso")?.value).toMatch(/Avulso LTDA/);
  });

  it("inclui intermediario quando informado", () => {
    const form = baseForm({
      intermediario: {
        ...defaultIntermediarioFields(),
        intermediario_location: "brasil",
        intermediario_name: "Broker SA",
      },
    });
    const lines = buildPessoasSummaryLines(form, labels);
    expect(lines.find((l) => l.label === "Intermediário")?.value).toMatch(/Broker SA/);
  });

  it("nao inclui intermediario quando nao_informado", () => {
    const lines = buildPessoasSummaryLines(baseForm(), labels);
    expect(lines.find((l) => l.label === "Intermediário")).toBeUndefined();
  });
});

describe("buildServicoSummaryLines", () => {
  it("resume municipio, servico e descricao", () => {
    const lines = buildServicoSummaryLines(baseForm(), labels);
    expect(lines.find((l) => l.label === "Município da prestação")?.value).toBe("Atibaia");
    expect(lines.find((l) => l.label === "Código de tributação")?.value).toMatch(/1\.01/);
    expect(lines.find((l) => l.label === "Descrição")?.value).toMatch(/Consultoria/);
  });

  it("mostra incidencia override quando ligado", () => {
    const form = baseForm({
      servico: {
        ...defaultServicoFormFields(),
        incidence_ibge_override: true,
        incidence_ibge_code: "3550308",
      },
    });
    const lines = buildServicoSummaryLines(form, labels);
    expect(lines.find((l) => l.label === "Incidência ISSQN")?.value).toBe("3550308");
  });

  it("trunca descricao longa com reticencias", () => {
    const long = "A".repeat(200);
    const lines = buildServicoSummaryLines(baseForm({ description: long }), labels);
    const desc = lines.find((l) => l.label === "Descrição")?.value ?? "";
    expect(desc.length).toBeLessThanOrEqual(161);
    expect(desc.endsWith("…")).toBe(true);
  });

  it("excecao QA — descricao vazia aparece como traco", () => {
    const lines = buildServicoSummaryLines(baseForm({ description: "   " }), labels);
    expect(lines.find((l) => l.label === "Descrição")?.value).toBe("—");
  });
});

describe("buildValoresSummaryLines", () => {
  it("resume valor e tributacao ISSQN", () => {
    const lines = buildValoresSummaryLines(baseForm(), 15000);
    expect(lines.find((l) => l.label === "Valor do serviço")?.value).toMatch(/150/);
    expect(lines.find((l) => l.label === "Tributação ISSQN")?.value).toMatch(/Tributável/);
  });

  it("inclui descontos apenas quando > 0", () => {
    const form = baseForm({
      valores: {
        ...defaultValoresFormFields(),
        unconditioned_discount_display: "10,00",
      },
    });
    const lines = buildValoresSummaryLines(form, 15000);
    expect(lines.find((l) => l.label === "Desconto incondicionado")).toBeTruthy();
    expect(lines.find((l) => l.label === "Desconto condicionado")).toBeUndefined();
  });

  it("inclui aliquota Simples quando estrategia exige", () => {
    const form = baseForm({
      valores: {
        ...defaultValoresFormFields(),
        approx_tax_strategy: "simples_nacional_rate",
        simples_nacional_rate_display: "6,00",
      },
    });
    const lines = buildValoresSummaryLines(form, 15000);
    expect(lines.find((l) => l.label === "Alíquota Simples")?.value).toBe("6,00%");
  });
});
