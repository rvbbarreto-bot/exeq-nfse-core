import { describe, expect, it } from "vitest";
import { emitIntermediarySchema, personLocationSchema } from "../src/emit-intermediary.js";

describe("personLocationSchema", () => {
  it("aceita valores do Emissor Nacional", () => {
    expect(personLocationSchema.safeParse("nao_informado").success).toBe(true);
    expect(personLocationSchema.safeParse("brasil").success).toBe(true);
    expect(personLocationSchema.safeParse("exterior").success).toBe(true);
  });

  it("rejeita valor inválido", () => {
    expect(personLocationSchema.safeParse("outro").success).toBe(false);
  });
});

describe("emitIntermediarySchema", () => {
  it("aceita objeto vazio (location default nao_informado)", () => {
    const parsed = emitIntermediarySchema.safeParse({});
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.location).toBe("nao_informado");
    }
  });

  it("aceita intermediário Brasil completo", () => {
    const parsed = emitIntermediarySchema.safeParse({
      location: "brasil",
      document: "11444777000161",
      name: "Intermediario LTDA",
      email: "int@test.com",
      phone: "11999999999",
      address: {
        street: "Rua A",
        number: "10",
        district: "Centro",
        zip_code: "12942440",
        ibge_code: "3504107",
        uf: "SP",
      },
    });
    expect(parsed.success).toBe(true);
  });

  it("rejeita documento inválido", () => {
    expect(
      emitIntermediarySchema.safeParse({
        location: "brasil",
        document: "123",
      }).success,
    ).toBe(false);
  });
});
