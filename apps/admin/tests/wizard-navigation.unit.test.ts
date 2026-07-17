import { describe, expect, it } from "vitest";
import type { NFSeWizardForm } from "../src/lib/nfse-wizard-form.js";
import {
  defaultIntermediarioFields,
  defaultTomadorPersonFields,
} from "../src/lib/pessoas-form.js";
import { defaultServicoFormFields } from "../src/lib/servico-form.js";
import { defaultTomadorFields } from "../src/lib/tomador-form.js";
import { defaultValoresFormFields } from "../src/lib/valores-form.js";
import {
  computeTabVisualStates,
  isPessoasTabComplete,
  isServicoTabComplete,
  isTabReachable,
  isValoresTabComplete,
  mapLegacyStepToTab,
  resolveActiveTab,
} from "../src/lib/wizard-navigation.js";

const baseForm = (): NFSeWizardForm => ({
  provider_id: "",
  customer_id: "",
  service_id: "",
  ibge_code: "3504107",
  competence_date: "2026-07-01",
  amount_display: "",
  description: "Servico de teste",
  fiscal_profile_name: "",
  tomador: defaultTomadorFields(),
  tomador_person: defaultTomadorPersonFields(),
  intermediario: defaultIntermediarioFields(),
  servico: defaultServicoFormFields(),
  valores: defaultValoresFormFields(),
});

describe("mapLegacyStepToTab", () => {
  it("mapeia steps legados para abas", () => {
    expect(mapLegacyStepToTab(0)).toBe("pessoas");
    expect(mapLegacyStepToTab(1)).toBe("servico");
    expect(mapLegacyStepToTab(2)).toBe("pessoas");
    expect(mapLegacyStepToTab(3)).toBe("emitir");
    expect(mapLegacyStepToTab(4)).toBe("emitir");
  });
});

describe("resolveActiveTab", () => {
  it("prioriza activeTab quando presente", () => {
    expect(resolveActiveTab({ activeTab: "valores", step: 0 })).toBe("valores");
  });

  it("migra step legado quando activeTab ausente", () => {
    expect(resolveActiveTab({ step: 1 })).toBe("servico");
  });

  it("default pessoas", () => {
    expect(resolveActiveTab({})).toBe("pessoas");
  });
});

describe("tab completion", () => {
  it("pessoas exige prestador e tomador (servico via CTN na aba Servico)", () => {
    const form = baseForm();
    expect(isPessoasTabComplete(form)).toBe(false);
    form.provider_id = "p";
    form.customer_id = "c";
    expect(isPessoasTabComplete(form)).toBe(true);
  });

  it("servico exige CTN, service_id, ibge, competencia e descricao", () => {
    const form = baseForm();
    expect(isServicoTabComplete(form)).toBe(false);
    form.service_id = "s";
    form.servico = { ...form.servico, codigo_tributacao_nacional: "01.07.01" };
    expect(isServicoTabComplete(form)).toBe(true);
    form.description = " ";
    expect(isServicoTabComplete(form)).toBe(false);
  });

  it("valores exige amount > 0", () => {
    expect(isValoresTabComplete(0)).toBe(false);
    expect(isValoresTabComplete(15000)).toBe(true);
  });
});

describe("isTabReachable", () => {
  it("bloqueia servico sem pessoas completa", () => {
    const form = baseForm();
    expect(isTabReachable("servico", form, 0)).toBe(false);
    form.provider_id = "p";
    form.customer_id = "c";
    expect(isTabReachable("servico", form, 0)).toBe(true);
  });

  it("bloqueia emitir sem valores", () => {
    const form = {
      ...baseForm(),
      provider_id: "p",
      customer_id: "c",
      service_id: "s",
      servico: { ...defaultServicoFormFields(), codigo_tributacao_nacional: "01.07.01" },
    };
    expect(isTabReachable("emitir", form, 0)).toBe(false);
    expect(isTabReachable("emitir", form, 100)).toBe(true);
  });
});

describe("computeTabVisualStates", () => {
  it("marca aba ativa e anteriores como done quando completas", () => {
    const form = {
      ...baseForm(),
      provider_id: "p",
      customer_id: "c",
    };
    const states = computeTabVisualStates("servico", form, 0);
    expect(states.pessoas).toBe("done");
    expect(states.servico).toBe("active");
    expect(states.valores).toBe("pending");
  });
});
