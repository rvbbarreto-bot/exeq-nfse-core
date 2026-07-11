import { describe, expect, it } from "vitest";
import {
  fiscalEngineResultToSnapshotTaxes,
  resolveEngineFromFlags,
} from "../src/modules/fiscal/fiscal-engine.adapter.js";
import { runFiscalEngine } from "@exeq/fiscal-engine";
import type { TaxResolveResponse } from "@exeq/shared";

const mockTax = {
  rule_id: "rule-1",
  catalog_version: 1,
  service_code: "1.01",
  tax_regime: "simples_nacional",
  resolved: {
    iss_rate: 0.02,
    iss_retained: false,
    irrf_rate: 0,
    pis_rate: 0,
    cofins_rate: 0,
    csll_rate: 0,
  },
} as TaxResolveResponse;

describe("fiscal-engine.adapter", () => {
  it("resolveEngineFromFlags espelha selectEngineKind", () => {
    expect(
      resolveEngineFromFlags("2027-06-15", {
        transitionMode: true,
        ibs: true,
        cbs: true,
      }),
    ).toBe("hybrid");

    expect(
      resolveEngineFromFlags("2027-06-15", {
        transitionMode: false,
        ibs: false,
        cbs: false,
      }),
    ).toBe("iss_legacy");
  });

  it("fiscalEngineResultToSnapshotTaxes inclui IBS/CBS no híbrido", () => {
    const result = runFiscalEngine({
      amount_cents: 10000,
      competence_date: "2027-06-15",
      ibge_code: "3504107",
      service_code: "1.01",
      legacy_iss: mockTax.resolved,
      flags: { transitionMode: true, ibs: true, cbs: true },
      legislation: {
        code: "TRANSITION-2027-v1",
        title: "Transição",
        valid_from: "2027-01-01",
        valid_to: "2029-12-31",
      },
      transition_rates: { ibs_rate: 0.001, cbs_rate: 0.009 },
    });

    const snapshot = fiscalEngineResultToSnapshotTaxes(result, mockTax);
    expect(snapshot.iss).toBeTruthy();
    expect((snapshot.ibs as { amount_cents: number }).amount_cents).toBe(10);
    expect((snapshot.cbs as { amount_cents: number }).amount_cents).toBe(90);
    expect(snapshot.rule_id).toBe("rule-1");
  });
});
