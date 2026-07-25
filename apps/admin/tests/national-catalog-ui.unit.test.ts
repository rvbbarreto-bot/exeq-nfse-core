import { describe, expect, it } from "vitest";
import {
  formatNationalServiceLabel,
  formatNationalServiceSupportText,
  formatNbsLabel,
  mapNationalTaxCodeToLc116,
  resolveServiceIdFromNationalCode,
} from "../src/lib/national-catalog-ui.js";

describe("national-catalog-ui", () => {
  it("formata label CTN no padrao PO", () => {
    expect(
      formatNationalServiceLabel({
        codigo: "01.07.01",
        descricao: "Suporte técnico em informática.",
      }),
    ).toBe("01.07.01 - Suporte técnico em informática.");
  });

  it("formata grupo › subgrupo", () => {
    expect(
      formatNationalServiceSupportText({
        grupo: "Serviços de Informática e congêneres.",
        subgrupo: "Suporte técnico em informática.",
      }),
    ).toBe("Serviços de Informática e congêneres. › Suporte técnico em informática.");
  });

  it("mapeia 01.07.01 para service_code 1.07", () => {
    expect(mapNationalTaxCodeToLc116("01.07.01")).toBe("1.07");
    expect(
      resolveServiceIdFromNationalCode("01.07.01", [
        { id: "a", service_code: "1.01" },
        { id: "b", service_code: "1.07" },
      ]),
    ).toBe("b");
  });
});
