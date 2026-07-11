import { describe, expect, it } from "vitest";
import {
  CANONICAL_CEP_BY_IBGE,
  coerceTomadorZipForIbge,
  isDeprecatedTomadorCepForIbge,
} from "../src/cep-ibge-coherence.js";

describe("cep-ibge-coherence", () => {
  it("marca CEP legado Atibaia", () => {
    expect(isDeprecatedTomadorCepForIbge("12940000", "3504107")).toBe(true);
    expect(isDeprecatedTomadorCepForIbge("12943480", "3504107")).toBe(false);
  });

  it("corrige 12940000 para CEP canonico Atibaia", () => {
    expect(coerceTomadorZipForIbge("12940000", "3504107")).toBe(CANONICAL_CEP_BY_IBGE["3504107"]);
    expect(coerceTomadorZipForIbge("12943480", "3504107")).toBe("12943480");
  });
});
