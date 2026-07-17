import { describe, expect, it } from "vitest";
import {
  defaultValoresFormFields,
  estimateNetAmountCents,
  parseOptionalCurrencyCents,
  validateValoresFields,
} from "../src/lib/valores-form.js";

describe("parseOptionalCurrencyCents", () => {
  it("vazio retorna 0", () => {
    expect(parseOptionalCurrencyCents("")).toBe(0);
    expect(parseOptionalCurrencyCents("  ")).toBe(0);
  });

  it("parseia valor pt-BR", () => {
    expect(parseOptionalCurrencyCents("1.500,00")).toBe(150000);
    expect(parseOptionalCurrencyCents("10,50")).toBe(1050);
  });
});

describe("validateValoresFields — caminho feliz", () => {
  it("defaults validos com valor > 0", () => {
    const result = validateValoresFields(15000, defaultValoresFormFields());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.municipal_tax_details?.issqn_operation).toBe("tributavel");
      expect(result.federal_tax_details?.pis_cofins_situation).toBe("01");
      expect(result.approx_tax_strategy).toBe("per_invoice_amount");
    }
  });

  it("exige aliquota quando estrategia e simples_nacional_rate", () => {
    const fields = {
      ...defaultValoresFormFields(),
      approx_tax_strategy: "simples_nacional_rate" as const,
      simples_nacional_rate_display: "6,00",
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.simples_nacional_rate).toBe(6);
  });

  it("payload com descontos e retencoes", () => {
    const fields = {
      ...defaultValoresFormFields(),
      unconditioned_discount_display: "10,00",
      conditioned_discount_display: "5,00",
      intermediary_amount_display: "20,00",
      irrf_display: "1,00",
    };
    const result = validateValoresFields(10000_00, fields);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.values_details).toMatchObject({
        unconditioned_discount_cents: 1000,
        conditioned_discount_cents: 500,
        intermediary_amount_cents: 2000,
      });
      expect(result.federal_tax_details?.irrf_cents).toBe(100);
    }
  });
});

describe("validateValoresFields — excecoes QA", () => {
  it("rejeita valor zero ou negativo", () => {
    expect(validateValoresFields(0, defaultValoresFormFields()).ok).toBe(false);
  });

  it("rejeita intermediario maior que o servico", () => {
    const fields = {
      ...defaultValoresFormFields(),
      intermediary_amount_display: "200,00",
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.field).toBe("intermediary_amount_display");
      expect(result.message).toMatch(/intermedi[aá]rio/i);
    }
  });

  it("rejeita soma de descontos maior que o servico", () => {
    const fields = {
      ...defaultValoresFormFields(),
      unconditioned_discount_display: "80,00",
      conditioned_discount_display: "30,00",
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/descontos/i);
  });

  it("rejeita ISSQN operation vazia", () => {
    const fields = { ...defaultValoresFormFields(), issqn_operation: "" as const };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("issqn_operation");
  });

  it("rejeita radios municipais nao respondidos (null)", () => {
    const fields = {
      ...defaultValoresFormFields(),
      exigibility_suspended: null,
    };
    expect(validateValoresFields(10000, fields).ok).toBe(false);

    const fields2 = {
      ...defaultValoresFormFields(),
      issqn_withheld: null,
    };
    expect(validateValoresFields(10000, fields2).ok).toBe(false);

    const fields3 = {
      ...defaultValoresFormFields(),
      municipal_benefit: null,
    };
    expect(validateValoresFields(10000, fields3).ok).toBe(false);
  });

  it("rejeita PIS/COFINS situacao vazia", () => {
    const fields = {
      ...defaultValoresFormFields(),
      pis_cofins_situation: "",
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("pis_cofins_situation");
  });

  it("rejeita estrategia de tributos aproximados vazia", () => {
    const fields = {
      ...defaultValoresFormFields(),
      approx_tax_strategy: "" as const,
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("approx_tax_strategy");
  });

  it("rejeita aliquota Simples ausente quando estrategia exige", () => {
    const fields = {
      ...defaultValoresFormFields(),
      approx_tax_strategy: "simples_nacional_rate" as const,
      simples_nacional_rate_display: "",
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("simples_nacional_rate_display");
  });

  it("rejeita aliquota Simples > 100% ou negativa", () => {
    const over = {
      ...defaultValoresFormFields(),
      approx_tax_strategy: "simples_nacional_rate" as const,
      simples_nacional_rate_display: "150",
    };
    expect(validateValoresFields(10000, over).ok).toBe(false);

    const neg = {
      ...defaultValoresFormFields(),
      approx_tax_strategy: "simples_nacional_rate" as const,
      simples_nacional_rate_display: "-1",
    };
    expect(validateValoresFields(10000, neg).ok).toBe(false);
  });

  it("aceita aliquota 0% e 100%", () => {
    expect(
      validateValoresFields(10000, {
        ...defaultValoresFormFields(),
        approx_tax_strategy: "simples_nacional_rate" as const,
        simples_nacional_rate_display: "0",
      }).ok,
    ).toBe(true);
    expect(
      validateValoresFields(10000, {
        ...defaultValoresFormFields(),
        approx_tax_strategy: "simples_nacional_rate" as const,
        simples_nacional_rate_display: "100",
      }).ok,
    ).toBe(true);
  });

  it("per_invoice_amount nao exige aliquota Simples", () => {
    const fields = {
      ...defaultValoresFormFields(),
      approx_tax_strategy: "per_invoice_amount" as const,
      simples_nacional_rate_display: "",
    };
    expect(validateValoresFields(10000, fields).ok).toBe(true);
  });

  it("regime especial vazio bloqueia", () => {
    const fields = {
      ...defaultValoresFormFields(),
      special_tax_regime: "",
    };
    const result = validateValoresFields(10000, fields);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("special_tax_regime");
  });
});

describe("estimateNetAmountCents", () => {
  it("subtrai descontos e retencoes", () => {
    const fields = {
      ...defaultValoresFormFields(),
      unconditioned_discount_display: "10,00",
      irrf_display: "5,00",
    };
    // 100,00 - 10,00 - 5,00 = 85,00
    expect(estimateNetAmountCents(10000, fields)).toBe(8500);
  });

  it("nao retorna negativo", () => {
    const fields = {
      ...defaultValoresFormFields(),
      unconditioned_discount_display: "200,00",
    };
    expect(estimateNetAmountCents(10000, fields)).toBe(0);
  });
});
