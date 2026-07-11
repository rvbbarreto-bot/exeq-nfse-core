import { describe, expect, it } from "vitest";

import {

  lc116ToCodigoTributacaoNacionalIss,

  mapExeqNfseV1ToFocusNfsen,

  shouldIncludeInscricaoMunicipalPrestador,

} from "./focus-nfsen.adapter.js";



const baseDto = {

  schema_version: "exeq.nfse.v1" as const,

  prestador: {

    cnpj: "11222333000181",

    razao_social: "Prestador LTDA",

    inscricao_municipal: "12345",

    regime_tributario: "simples_nacional" as const,

  },

  tomador: {

    documento: "52998224725",

    nome: "Tomador Teste",

  },

  servico: {

    codigo: "1.01",

    descricao: "Analise de sistemas",

    ibge_prestacao: "3504107",

    valor_servico_cents: 150000,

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



function findNullish(obj: unknown, path = ""): string[] {

  if (typeof obj !== "object" || obj === null) return [];

  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) => {

    const p = path ? `${path}.${k}` : k;

    if (v === undefined || v === null || v === "") return [p];

    return findNullish(v, p);

  });

}



describe("lc116ToCodigoTributacaoNacionalIss", () => {

  it("mapeia 1.01 para 010101", () => {

    expect(lc116ToCodigoTributacaoNacionalIss("1.01")).toBe("010101");

  });

});



describe("shouldIncludeInscricaoMunicipalPrestador", () => {

  it("Atibaia — regras municipais proíbem IM (E0120)", () => {

    expect(

      shouldIncludeInscricaoMunicipalPrestador({

        ...baseDto,

        regras_municipais: { enviar_inscricao_municipal_prestador: false },

      }),

    ).toBe(false);

  });



  it("município genérico — envia IM quando cadastrada", () => {

    expect(

      shouldIncludeInscricaoMunicipalPrestador({

        ...baseDto,

        servico: { ...baseDto.servico, ibge_prestacao: "3507605" },

        regras_municipais: { enviar_inscricao_municipal_prestador: true },

      }),

    ).toBe(true);

  });

});



describe("mapExeqNfseV1ToFocusNfsen", () => {

  it("município genérico inclui inscricao_municipal_prestador no payload", () => {

    const payload = mapExeqNfseV1ToFocusNfsen({

      ...baseDto,

      servico: { ...baseDto.servico, ibge_prestacao: "3507605" },

      regras_municipais: { enviar_inscricao_municipal_prestador: true },

    });



    expect(payload.inscricao_municipal_prestador).toBe("12345");

    const serialized = JSON.parse(JSON.stringify(payload));

    expect(serialized).toHaveProperty("inscricao_municipal_prestador", "12345");

  });



  it("Atibaia omite inscricao_municipal_prestador — JSON sem o campo (E0120)", () => {

    const payload = mapExeqNfseV1ToFocusNfsen({

      ...baseDto,

      prestador: { ...baseDto.prestador, inscricao_municipal: "64021" },

      regras_municipais: {

        enviar_inscricao_municipal_prestador: false,

      },

    });



    expect(payload.inscricao_municipal_prestador).toBeUndefined();

    const serialized = JSON.parse(JSON.stringify(payload));

    expect(serialized).not.toHaveProperty("inscricao_municipal_prestador");

  });



  it("tomador minimo — sem campos de endereco no payload", () => {

    const payload = mapExeqNfseV1ToFocusNfsen({

      ...baseDto,

      regras_municipais: { enviar_inscricao_municipal_prestador: true },

    });



    expect(payload).toMatchObject({

      cnpj_prestador: "11222333000181",

      cpf_tomador: "52998224725",

      razao_social_tomador: "Tomador Teste",

      codigo_municipio_prestacao: 3504107,

    });

    expect(payload.cep_tomador).toBeUndefined();

    expect(payload.logradouro_tomador).toBeUndefined();

    expect(payload.codigo_municipio_tomador).toBeUndefined();

    expect(findNullish(payload)).toEqual([]);

  });



  it("CNPJ tomador — envia endereco e IBGE quando informados", () => {

    const payload = mapExeqNfseV1ToFocusNfsen({

      ...baseDto,

      tomador: {

        documento: "11444777000161",

        nome: "Tomador Homologacao PJ",

        endereco: {

          street: "Rua Plinio da Silva Reis",

          number: "377",

          district: "Centro",

          zip_code: "14680000",

          ibge_code: "3524303",

        },

      },

      regras_municipais: { enviar_inscricao_municipal_prestador: false },

    });



    expect(payload).toMatchObject({

      cnpj_tomador: "11444777000161",

      cep_tomador: "14680000",

      codigo_municipio_tomador: 3524303,

      logradouro_tomador: "Rua Plinio da Silva Reis",

      numero_tomador: "377",

    });

  });



  it("corrige CEP legado 12940000 para Atibaia quando IBGE informado (E0240)", () => {

    const payload = mapExeqNfseV1ToFocusNfsen({

      ...baseDto,

      tomador: {

        documento: "11444777000161",

        nome: "Tomador Atibaia",

        endereco: {

          street: "Rua Jose Florido",

          number: "108",

          district: "Jardim Alvinopolis",

          zip_code: "12940000",

          ibge_code: "3504107",

        },

      },

      regras_municipais: { enviar_inscricao_municipal_prestador: false },

    });



    expect(payload.cep_tomador).toBe("12943480");

    expect(payload.codigo_municipio_tomador).toBe(3504107);

  });



  it("tomador estrangeiro — pais/codigo_pais sem CEP", () => {

    const payload = mapExeqNfseV1ToFocusNfsen({

      ...baseDto,

      tomador: {

        documento: "11444777000161",

        nome: "Acme Corp International",

        endereco: {

          country_code: "USA",

          country_name: "Estados Unidos",

        },

      },

    });



    expect(payload.pais_tomador).toBe("Estados Unidos");

    expect(payload.codigo_pais_tomador).toBe("USA");

    expect(payload.cep_tomador).toBeUndefined();

    expect(findNullish(payload)).toEqual([]);

  });

});

