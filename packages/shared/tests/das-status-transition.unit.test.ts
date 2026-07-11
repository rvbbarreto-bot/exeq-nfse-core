import { describe, expect, it } from "vitest";
import { evaluateGuiaFiscalStatusTransition } from "../src/das-status-transition.js";

describe("das status transition", () => {
  it("permite DISPONIVEL -> PAGO", () => {
    expect(evaluateGuiaFiscalStatusTransition("DISPONIVEL", "PAGO")).toBe("allow");
  });

  it("nega PAGO -> DISPONIVEL", () => {
    expect(evaluateGuiaFiscalStatusTransition("PAGO", "DISPONIVEL")).toBe("deny");
  });
});
