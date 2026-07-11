import { describe, expect, it } from "vitest";
import {
  looksLikeCityName,
  looksLikeDistrictName,
  looksLikeBrazilianZipCode,
  looksLikePersonName,
  looksLikePhoneNumber,
  parseStreetAndNumber,
} from "../src/channel-address-heuristics.js";

describe("channel-address-heuristics", () => {
  it("parseStreetAndNumber separa rua e número", () => {
    expect(parseStreetAndNumber("Rua josé florido 108")).toEqual({
      street: "Rua josé florido",
      number: "108",
    });
  });

  it("ignora telefone como número do imóvel", () => {
    expect(looksLikePhoneNumber("11999006600")).toBe(true);
    expect(parseStreetAndNumber("11999006600")).toEqual({});
  });

  it("detecta bairro em linha livre", () => {
    expect(looksLikeDistrictName("Jardim Alvinopolis")).toBe(true);
    expect(looksLikeDistrictName("Rua josé florido 108")).toBe(false);
  });

  it("detecta cidade sem confundir com nome longo", () => {
    expect(looksLikeCityName("Atibaia")).toBe(true);
    expect(looksLikeCityName("Maria Carolina de Oliveira Vitoriano")).toBe(false);
  });

  it("detecta nome de pessoa sem confundir com endereço", () => {
    expect(looksLikePersonName("Maria Carolina de Oliveira Vitoriano")).toBe(true);
    expect(looksLikePersonName("Rua josé florido 108")).toBe(false);
    expect(looksLikePersonName("Jardim Alvinopolis")).toBe(false);
  });

  it("CEP não confunde com data dd/mm/aaaa", () => {
    expect(looksLikeBrazilianZipCode("12943480")).toBe(true);
    expect(looksLikeBrazilianZipCode("22/06/2026")).toBe(false);
  });
});
