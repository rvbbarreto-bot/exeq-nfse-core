import { describe, expect, it } from "vitest";
import {
  extractFiscalServiceCode,
  looksLikeDate,
  looksLikeMonetaryValue,
  parseAmountCentsFromLabel,
  isValidTomadorDocument,
} from "@exeq/shared";
import {
  isValidAddressNumber,
  looksLikePhoneNumber,
} from "../src/channel-address-heuristics.js";

describe("validação tomador e heurísticas ERRO 2/7/8", () => {
  it("CPF 263.911.188-88 inválido", () => {
    expect(isValidTomadorDocument("263.911.188-88")).toBe(false);
  });

  it("CPF 529.982.247-25 válido", () => {
    expect(isValidTomadorDocument("529.982.247-25")).toBe(true);
  });

  it("CPF 263.911.188-41 válido matematicamente", () => {
    expect(isValidTomadorDocument("263.911.188-41")).toBe(true);
  });

  it("52998224725 é CPF, não telefone", () => {
    expect(looksLikePhoneNumber("52998224725")).toBe(false);
    expect(isValidTomadorDocument("52998224725")).toBe(true);
  });

  it("11999998888 é telefone celular", () => {
    expect(looksLikePhoneNumber("11999998888")).toBe(true);
  });

  it("108 é número de imóvel válido", () => {
    expect(isValidAddressNumber("108")).toBe(true);
  });

  it("CPF não é número de imóvel", () => {
    expect(isValidAddressNumber("52998224725")).toBe(false);
  });

  it("22/06/2026 é data, não CEP", () => {
    expect(looksLikeDate("22/06/2026")).toBe(true);
    expect(parseAmountCentsFromLabel("22/06/2026")).toBeUndefined();
  });

  it("12943480 não é valor monetário", () => {
    expect(looksLikeMonetaryValue("12943480")).toBe(false);
  });

  it("01.07.01 é código fiscal, não valor", () => {
    expect(extractFiscalServiceCode("01.07.01")).toBe("01.07.01");
    expect(parseAmountCentsFromLabel("01.07.01")).toBeUndefined();
  });

  it("199,00 é valor monetário", () => {
    expect(looksLikeMonetaryValue("199,00")).toBe(true);
    expect(parseAmountCentsFromLabel("199,00")).toBe(19_900);
  });
});
