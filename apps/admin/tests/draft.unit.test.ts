import { describe, expect, it } from "vitest";
import { normalizeNfseDraftForTest } from "../src/services/draft.js";
import { defaultTomadorFields } from "../src/lib/tomador-form.js";

describe("nfse draft — activeTab migration", () => {
  it("retorna null sem provider nem customer", () => {
    expect(normalizeNfseDraftForTest({})).toBeNull();
  });

  it("usa activeTab quando informado", () => {
    const draft = normalizeNfseDraftForTest({
      provider_id: "p",
      customer_id: "c",
      activeTab: "valores",
    });
    expect(draft?.activeTab).toBe("valores");
  });

  it("migra step legado 1 para servico", () => {
    const draft = normalizeNfseDraftForTest({
      provider_id: "p",
      customer_id: "c",
      step: 1,
    });
    expect(draft?.activeTab).toBe("servico");
  });

  it("migra step legado 2 (tomador) para pessoas", () => {
    const draft = normalizeNfseDraftForTest({
      provider_id: "p",
      customer_id: "c",
      step: 2,
      tomador: { ...defaultTomadorFields(), override_tomador: true },
    });
    expect(draft?.activeTab).toBe("pessoas");
  });

  it("migra step legado 3 para emitir", () => {
    const draft = normalizeNfseDraftForTest({
      provider_id: "p",
      customer_id: "c",
      step: 3,
    });
    expect(draft?.activeTab).toBe("emitir");
  });
});
