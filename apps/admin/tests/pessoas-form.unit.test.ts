import { describe, expect, it } from "vitest";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
  validateIntermediarioFields,
  validatePessoasFields,
} from "../src/lib/pessoas-form.js";
import { defaultTomadorFields } from "../src/lib/tomador-form.js";

const IBGE_ATIBAIA = "3504107";

describe("validatePessoasFields — tomador", () => {
  it("tomador nao informado sem campos extras nao bloqueia emissao", () => {
    const result = validatePessoasFields(
      defaultTomadorPersonFields(),
      defaultTomadorFields(),
      IBGE_ATIBAIA,
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tomador).toBeUndefined();
      expect(result.tomador_location).toBeUndefined();
    }
  });

  it("tomador cadastrado (location brasil, sem avulso) usa cadastro", () => {
    const person = { ...defaultTomadorPersonFields(), tomador_location: "brasil" as const };
    const result = validatePessoasFields(person, defaultTomadorFields(), IBGE_ATIBAIA);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tomador).toBeUndefined();
      expect(result.tomador_location).toBe("brasil");
    }
  });

  it("tomador avulso Brasil com documento e nome", () => {
    const person = {
      ...defaultTomadorPersonFields(),
      tomador_location: "brasil" as const,
      tomador_document: "11.444.777/0001-61",
      tomador_name: "Tomador Avulso LTDA",
      tomador_email: "avulso@test.com",
      tomador_phone: "(11) 98765-4321",
    };
    const result = validatePessoasFields(person, defaultTomadorFields(), IBGE_ATIBAIA);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tomador).toMatchObject({
        document: "11444777000161",
        name: "Tomador Avulso LTDA",
        email: "avulso@test.com",
        phone: "11987654321",
      });
      expect(result.tomador_location).toBe("brasil");
    }
  });

  it("documento informado exige nome", () => {
    const person = {
      ...defaultTomadorPersonFields(),
      tomador_location: "brasil" as const,
      tomador_document: "11444777000161",
    };
    const result = validatePessoasFields(person, defaultTomadorFields(), IBGE_ATIBAIA);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/nome/i);
  });

  it("rejeita documento com tamanho invalido", () => {
    const person = {
      ...defaultTomadorPersonFields(),
      tomador_location: "brasil" as const,
      tomador_document: "123456",
      tomador_name: "Nome Valido",
    };
    const result = validatePessoasFields(person, defaultTomadorFields(), IBGE_ATIBAIA);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/CPF|CNPJ/i);
  });

  it("tomador exterior exige pais", () => {
    const person = {
      ...defaultTomadorPersonFields(),
      tomador_location: "exterior" as const,
      tomador_name: "Foreign Corp",
    };
    const result = validatePessoasFields(person, defaultTomadorFields(), IBGE_ATIBAIA);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/pa[ií]s/i);
  });

  it("tomador exterior com pais monta address com country", () => {
    const person = {
      ...defaultTomadorPersonFields(),
      tomador_location: "exterior" as const,
      tomador_name: "Foreign Corp",
      tomador_country_name: "Estados Unidos",
      tomador_country_code: "US",
    };
    const result = validatePessoasFields(person, defaultTomadorFields(), IBGE_ATIBAIA);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tomador?.address).toMatchObject({
        country_name: "Estados Unidos",
        country_code: "US",
      });
      expect(result.tomador_location).toBe("exterior");
    }
  });

  it("combina pessoa avulsa com endereco override", () => {
    const person = {
      ...defaultTomadorPersonFields(),
      tomador_location: "brasil" as const,
      tomador_document: "11444777000161",
      tomador_name: "Tomador Completo",
    };
    const address = {
      ...defaultTomadorFields(),
      override_tomador: true,
      tomador_street: "Rua Teste",
      tomador_number: "100",
      tomador_district: "Centro",
      tomador_zip: "12943-480",
      tomador_uf: "SP",
    };
    const result = validatePessoasFields(person, address, IBGE_ATIBAIA);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.tomador?.address).toMatchObject({
        street: "Rua Teste",
        zip_code: "12943480",
        ibge_code: IBGE_ATIBAIA,
      });
      expect(result.tomador?.document).toBe("11444777000161");
    }
  });

  it("propaga erro de endereco invalido", () => {
    const address = {
      ...defaultTomadorFields(),
      override_tomador: true,
      tomador_street: "Rua Sem Numero",
    };
    const result = validatePessoasFields(
      defaultTomadorPersonFields(),
      address,
      IBGE_ATIBAIA,
    );
    expect(result.ok).toBe(false);
  });
});

describe("validateIntermediarioFields", () => {
  it("nao informado nao bloqueia e nao gera bloco", () => {
    const result = validateIntermediarioFields(defaultIntermediarioFields());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.intermediary).toBeUndefined();
  });

  it("intermediario Brasil completo", () => {
    const result = validateIntermediarioFields({
      ...defaultIntermediarioFields(),
      intermediario_location: "brasil",
      intermediario_document: "114.447.770-00161",
      intermediario_name: "Intermediario LTDA",
      intermediario_email: "int@test.com",
      intermediario_phone: "11 99999-8888",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.intermediary).toMatchObject({
        location: "brasil",
        document: "11444777000161",
        name: "Intermediario LTDA",
        phone: "11999998888",
      });
    }
  });

  it("intermediario Brasil sem campos usa apenas location", () => {
    const result = validateIntermediarioFields({
      ...defaultIntermediarioFields(),
      intermediario_location: "brasil",
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.intermediary?.location).toBe("brasil");
  });

  it("documento invalido rejeita", () => {
    const result = validateIntermediarioFields({
      ...defaultIntermediarioFields(),
      intermediario_location: "brasil",
      intermediario_document: "12345",
      intermediario_name: "Nome",
    });
    expect(result.ok).toBe(false);
  });

  it("documento informado exige nome", () => {
    const result = validateIntermediarioFields({
      ...defaultIntermediarioFields(),
      intermediario_location: "brasil",
      intermediario_document: "11444777000161",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/nome/i);
  });

  it("exterior exige pais", () => {
    const result = validateIntermediarioFields({
      ...defaultIntermediarioFields(),
      intermediario_location: "exterior",
      intermediario_name: "Foreign Broker",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.message).toMatch(/pa[ií]s/i);
  });

  it("exterior com pais monta address", () => {
    const result = validateIntermediarioFields({
      ...defaultIntermediarioFields(),
      intermediario_location: "exterior",
      intermediario_name: "Foreign Broker",
      intermediario_country_name: "Portugal",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.intermediary?.address).toMatchObject({ country_name: "Portugal" });
    }
  });
});
