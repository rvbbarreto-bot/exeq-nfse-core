import { describe, expect, it } from "vitest";
import { normalizeText } from "./text-normalize.js";

describe("normalizeText", () => {
  it("remove acentos e lowercases", () => {
    expect(normalizeText("Análise e Desenvolvimento")).toBe("analise e desenvolvimento");
  });

  it("faz trim", () => {
    expect(normalizeText("  Software  ")).toBe("software");
  });
});
