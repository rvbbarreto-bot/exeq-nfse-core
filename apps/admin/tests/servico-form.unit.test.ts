import { describe, expect, it } from "vitest";
import {
  defaultServicoFormFields,
  normalizeIbgeInput,
  validateCompetenceDate,
  validateIbgeCode,
  validateServiceDescription,
  validateServicoFields,
} from "../src/lib/servico-form.js";

const validCore = {
  ibge_code: "3504107",
  competence_date: "2026-07-01",
  description: "Consultoria em tecnologia da informacao",
};

const validDetails = () => ({
  ...defaultServicoFormFields(),
  codigo_tributacao_nacional: "01.07.01",
});

describe("validateIbgeCode — excecoes QA", () => {
  it("rejeita vazio", () => {
    expect(validateIbgeCode("").ok).toBe(false);
  });

  it("rejeita IBGE com menos de 7 digitos", () => {
    const r = validateIbgeCode("35041");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/7 dígitos/i);
  });

  it("rejeita IBGE com letras", () => {
    const r = validateIbgeCode("35041AB");
    expect(r.ok).toBe(false);
  });

  it("aceita IBGE valido e normaliza digitos", () => {
    const r = validateIbgeCode("3504107");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value).toBe("3504107");
  });
});

describe("validateCompetenceDate — excecoes QA", () => {
  it("rejeita competencia vazia", () => {
    expect(validateCompetenceDate("").ok).toBe(false);
  });

  it("rejeita formato invalido", () => {
    expect(validateCompetenceDate("01/07/2026").ok).toBe(false);
    expect(validateCompetenceDate("2026-7-1").ok).toBe(false);
  });

  it("rejeita data inexistente (31/02)", () => {
    const r = validateCompetenceDate("2026-02-31");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/inexistente/i);
  });

  it("rejeita ano fora da faixa operacional", () => {
    expect(validateCompetenceDate("2019-01-01").ok).toBe(false);
    expect(validateCompetenceDate("2036-01-01").ok).toBe(false);
  });

  it("aceita competencia valida", () => {
    const r = validateCompetenceDate("2026-06-15");
    expect(r.ok).toBe(true);
  });
});

describe("validateServiceDescription — excecoes QA", () => {
  it("rejeita vazia ou so espacos", () => {
    expect(validateServiceDescription("").ok).toBe(false);
    expect(validateServiceDescription("   ").ok).toBe(false);
  });

  it("rejeita descricao com 1 caractere", () => {
    expect(validateServiceDescription("A").ok).toBe(false);
  });

  it("rejeita descricao acima de 2000 caracteres", () => {
    const r = validateServiceDescription("x".repeat(2001));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toMatch(/2000/);
  });

  it("aceita descricao no limite (2 e 2000)", () => {
    expect(validateServiceDescription("AB").ok).toBe(true);
    expect(validateServiceDescription("x".repeat(2000)).ok).toBe(true);
  });
});

describe("validateServicoFields — caminho feliz e excecoes", () => {
  it("payload minimo valido com defaults", () => {
    const result = validateServicoFields(validCore, validDetails());
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.description).toBe(validCore.description);
      expect(result.service_details?.service_tax_exception).toBe(false);
      expect(result.service_details?.codigo_tributacao_nacional).toBe("01.07.01");
    }
  });

  it("exige Codigo de Tributacao Nacional", () => {
    const result = validateServicoFields(validCore, defaultServicoFormFields());
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("codigo_tributacao_nacional");
  });

  it("bloqueia prestacao no exterior (piloto)", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      prestacao_country: "EX",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.field).toBe("prestacao_country");
      expect(result.message).toMatch(/exterior/i);
    }
  });

  it("override de incidencia sem IBGE bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      incidence_ibge_override: true,
      incidence_ibge_code: "",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("incidence_ibge_code");
  });

  it("override de incidencia com IBGE curto bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      incidence_ibge_override: true,
      incidence_ibge_code: "123",
    });
    expect(result.ok).toBe(false);
  });

  it("override de incidencia valido entra no service_details", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      incidence_ibge_override: true,
      incidence_ibge_code: "3550308",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.service_details?.incidence_ibge_code).toBe("3550308");
    }
  });

  it("imunidade/exportacao = Sim persiste flag", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      service_tax_exception: true,
    });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.service_details?.service_tax_exception).toBe(true);
  });

  it("service_tax_exception null bloqueia (radio nao marcado)", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      service_tax_exception: null,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("service_tax_exception");
  });

  it("NBS com caracteres invalidos bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      nbs_code: "NBS com espaços!!!",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("nbs_code");
  });

  it("NBS acima de 20 caracteres bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      nbs_code: "123456789012345678901",
    });
    expect(result.ok).toBe(false);
  });

  it("CTN invalido bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      codigo_tributacao_nacional: "1.07",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("codigo_tributacao_nacional");
  });

  it("CTN valido entra em service_details", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      codigo_tributacao_nacional: "01.07.01",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.service_details?.codigo_tributacao_nacional).toBe("01.07.01");
    }
  });

  it("doc responsabilidade tecnica > 120 bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      technical_responsibility_doc: "A".repeat(121),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("technical_responsibility_doc");
  });

  it("reference_doc > 2000 bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      reference_doc: "R".repeat(2001),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("reference_doc");
  });

  it("purchase_order > 120 bloqueia", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      purchase_order_number: "P".repeat(121),
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.field).toBe("purchase_order_number");
  });

  it("payload completo com complementares", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      nbs_code: "115013000",
      technical_responsibility_doc: "ART-123",
      reference_doc: "Contrato 2026",
      additional_info: "Obs QA",
      purchase_order_number: "PO-999",
      service_tax_exception: false,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.service_details).toMatchObject({
        nbs_code: "115013000",
        purchase_order_number: "PO-999",
        technical_responsibility_doc: "ART-123",
      });
    }
  });

  it("campos so com espacos sao tratados como vazios (nao enviados)", () => {
    const result = validateServicoFields(validCore, {
      ...validDetails(),
      nbs_code: "   ",
      reference_doc: "  ",
      additional_info: "\t",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.service_details?.nbs_code).toBeUndefined();
      expect(result.service_details?.reference_doc).toBeUndefined();
    }
  });
});

describe("normalizeIbgeInput", () => {
  it("remove nao-digitos e limita a 7", () => {
    expect(normalizeIbgeInput("35.041-07abc")).toBe("3504107");
    expect(normalizeIbgeInput("1234567890")).toBe("1234567");
  });
});
