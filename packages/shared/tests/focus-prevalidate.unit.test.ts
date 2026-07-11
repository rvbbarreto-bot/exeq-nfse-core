import { describe, expect, it } from "vitest";
import {
  assertFocusPrevalidate,
  FocusPrevalidateError,
  prevalidateExeqNfseV1ForFocus,
} from "../src/focus-prevalidate.js";

const validDto = {
  schema_version: "exeq.nfse.v1" as const,
  prestador: {
    cnpj: "11222333000181",
    razao_social: "Prestador LTDA",
    regime_tributario: "simples_nacional" as const,
  },
  tomador: {
    documento: "52998224725",
    nome: "Tomador",
  },
  servico: {
    codigo: "1.01",
    descricao: "Analise de sistemas",
    ibge_prestacao: "3504107",
    valor_servico_cents: 100000,
    competencia: "2026-06-01",
  },
  tributacao: {
    iss_aliquota: 0.02,
    iss_retido: false,
    irrf_aliquota: 0,
    pis_aliquota: 0,
    cofins_aliquota: 0,
    csll_aliquota: 0,
    simples_codigo_tributacao: 3,
  },
};

describe("focus-prevalidate", () => {
  it("aceita DTO com tomador minimo (sem endereco)", () => {
    expect(() => assertFocusPrevalidate(validDto)).not.toThrow();
  });

  it("aceita tomador de municipio diferente do prestador", () => {
    expect(() =>
      assertFocusPrevalidate({
        ...validDto,
        servico: { ...validDto.servico, ibge_prestacao: "3505708" },
        tomador: {
          documento: "11444777000161",
          nome: "Tomador Barueri",
          endereco: {
            street: "Av Brasil",
            number: "100",
            district: "Centro",
            zip_code: "06401000",
            ibge_code: "3505708",
          },
        },
      }),
    ).not.toThrow();
  });

  it("aceita prestacao em qualquer municipio IBGE valido", () => {
    const issues = prevalidateExeqNfseV1ForFocus({
      ...validDto,
      servico: { ...validDto.servico, ibge_prestacao: "3550308" },
    });
    expect(issues.some((i) => i.code === "MUNICIPIO_NAO_HOMOLOGADO")).toBe(false);
  });

  it("rejeita Simples sem codigo tributacao", () => {
    expect(() =>
      assertFocusPrevalidate({
        ...validDto,
        tributacao: { ...validDto.tributacao, simples_codigo_tributacao: undefined },
      }),
    ).toThrow(FocusPrevalidateError);
  });

  it("nao exige endereco do tomador", () => {
    const issues = prevalidateExeqNfseV1ForFocus({
      ...validDto,
      tomador: { documento: "52998224725", nome: "Tomador" },
    });
    expect(issues.some((i) => i.code === "TOMADOR_CEP_OBRIGATORIO")).toBe(false);
    expect(issues.some((i) => i.code === "TOMADOR_IBGE_OBRIGATORIO")).toBe(false);
  });

  it("valida coerencia CEP x IBGE quando ambos informados", () => {
    const issues = prevalidateExeqNfseV1ForFocus({
      ...validDto,
      tomador: {
        documento: "52998224725",
        nome: "Tomador",
        endereco: {
          street: "Rua Teste",
          number: "1",
          district: "Centro",
          zip_code: "12940000",
          ibge_code: "3504107",
        },
      },
    });
    expect(issues.some((i) => i.code === "TOMADOR_CEP_IBGE_INCOERENTE")).toBe(true);
  });
});
