import { describe, expect, it } from "vitest";
import { emitServiceDetailsSchema } from "../src/emit-service-details.js";

describe("emitServiceDetailsSchema", () => {
  it("aceita objeto vazio (tudo omitido)", () => {
    const parsed = emitServiceDetailsSchema.safeParse({});
    expect(parsed.success).toBe(true);
  });

  it("aceita payload completo válido", () => {
    const parsed = emitServiceDetailsSchema.safeParse({
      service_tax_exception: true,
      incidence_ibge_code: "3504107",
      nbs_code: "1.0101",
      technical_responsibility_doc: "ART-123",
      reference_doc: "Contrato 2026",
      additional_info: "Obs complementares",
      purchase_order_number: "PO-999",
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita incidence_ibge_code inválido", () => {
    const parsed = emitServiceDetailsSchema.safeParse({
      incidence_ibge_code: "123",
    });
    expect(parsed.success).toBe(false);
  });
});
