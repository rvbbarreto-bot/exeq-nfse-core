import { describe, expect, it } from "vitest";
import {
  approxTaxStrategySchema,
  federalTaxDetailsSchema,
  municipalTaxDetailsSchema,
  valuesDetailsSchema,
} from "../src/emit-tax-details.js";

describe("municipalTaxDetailsSchema", () => {
  it("aceita objeto vazio", () => {
    expect(municipalTaxDetailsSchema.safeParse({}).success).toBe(true);
  });

  it("aceita operação tributável com flags", () => {
    const parsed = municipalTaxDetailsSchema.safeParse({
      issqn_operation: "tributavel",
      special_tax_regime: "nenhum",
      exigibility_suspended: false,
      issqn_withheld: true,
      municipal_benefit: false,
      base_reduction_applied: false,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita issqn_operation inválida", () => {
    expect(
      municipalTaxDetailsSchema.safeParse({ issqn_operation: "outro" }).success,
    ).toBe(false);
  });
});

describe("federalTaxDetailsSchema", () => {
  it("aceita objeto vazio", () => {
    expect(federalTaxDetailsSchema.safeParse({}).success).toBe(true);
  });

  it("aceita valores em centavos", () => {
    const parsed = federalTaxDetailsSchema.safeParse({
      pis_cofins_situation: "01",
      pis_cofins_csll_withholding_type: "nenhuma",
      irrf_cents: 100,
      social_contributions_withheld_cents: 0,
      social_security_withheld_cents: 50,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita irrf_cents negativo", () => {
    expect(federalTaxDetailsSchema.safeParse({ irrf_cents: -1 }).success).toBe(false);
  });
});

describe("valuesDetailsSchema", () => {
  it("aceita objeto vazio", () => {
    expect(valuesDetailsSchema.safeParse({}).success).toBe(true);
  });

  it("aceita descontos", () => {
    expect(
      valuesDetailsSchema.safeParse({
        intermediary_amount_cents: 0,
        unconditioned_discount_cents: 100,
        conditioned_discount_cents: 50,
      }).success,
    ).toBe(true);
  });
});

describe("approxTaxStrategySchema", () => {
  it("aceita estratégias conhecidas", () => {
    expect(approxTaxStrategySchema.safeParse("per_invoice_amount").success).toBe(true);
    expect(approxTaxStrategySchema.safeParse("percentage_config").success).toBe(true);
    expect(approxTaxStrategySchema.safeParse("simples_nacional_rate").success).toBe(true);
  });

  it("rejeita valor desconhecido", () => {
    expect(approxTaxStrategySchema.safeParse("outro").success).toBe(false);
  });
});
