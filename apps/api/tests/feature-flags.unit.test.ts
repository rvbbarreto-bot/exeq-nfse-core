import { describe, expect, it } from "vitest";
import { selectEngineKind } from "@exeq/fiscal-engine";
import {
  FISCAL_FEATURE_FLAG_KEYS,
  isFiscalFeatureFlagKey,
} from "@exeq/shared";

describe("fiscal feature flags", () => {
  it("reconhece chaves RFC", () => {
    for (const key of FISCAL_FEATURE_FLAG_KEYS) {
      expect(isFiscalFeatureFlagKey(key)).toBe(true);
    }
    expect(isFiscalFeatureFlagKey("FEATURE_UNKNOWN")).toBe(false);
  });

  it("resolveFiscalEngine retorna iss_legacy antes de 2027", async () => {
    const engine = selectEngineKind("2026-06-21", {
      transitionMode: true,
      ibs: true,
      cbs: true,
    });
    expect(engine).toBe("iss_legacy");
  });
});
