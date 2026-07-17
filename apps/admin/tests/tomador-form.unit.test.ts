import { describe, expect, it } from "vitest";
import {
  defaultTomadorFields,
  tomadorCepWarning,
  validateTomadorFields,
} from "../src/lib/tomador-form.js";

describe("tomador-form", () => {
  it("nao exige tomador quando override desligado", () => {
    const result = validateTomadorFields(defaultTomadorFields(), "3504107");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.tomador).toBeUndefined();
  });

  it("alerta CEP legado incoerente com IBGE Atibaia", () => {
    const msg = tomadorCepWarning("12940000", "3504107");
    expect(msg).toMatch(/12943-480/);
  });

  it("valida endereco completo quando override ligado", () => {
    const fields = {
      ...defaultTomadorFields(),
      override_tomador: true,
      tomador_street: "Rua Teste",
      tomador_number: "100",
      tomador_district: "Centro",
      tomador_zip: "12940000",
      tomador_uf: "SP",
    };
    const result = validateTomadorFields(fields, "3504107");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tomador?.address?.zip_code).toBe("12943480");
    }
  });

  it("rejeita endereco incompleto", () => {
    const fields = {
      ...defaultTomadorFields(),
      override_tomador: true,
      tomador_street: "Rua Teste",
    };
    const result = validateTomadorFields(fields, "3504107");
    expect(result.ok).toBe(false);
  });
});
