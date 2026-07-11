import { describe, expect, it } from "vitest";
import { isHomologEmissionGateReady } from "../src/homolog-emission-gate.js";

describe("homolog-emission-gate", () => {
  it("bloqueia mock quando canal em produção/QA", () => {
    const r = isHomologEmissionGateReady(
      { focus: { mock: true }, atibaia_routing: { provider: "focus_nacional" } },
      { channelProduction: true },
    );
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/FOCUS_MOCK=false/);
  });

  it("aceita Focus real para canal produção", () => {
    const r = isHomologEmissionGateReady(
      { focus: { mock: false }, atibaia_routing: { provider: "focus_nacional" } },
      { channelProduction: true },
    );
    expect(r.ok).toBe(true);
    expect(r.mode).toBe("focus_nacional_real");
  });
});
