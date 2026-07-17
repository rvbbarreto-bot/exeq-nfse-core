import { describe, expect, it } from "vitest";
import { clampCatalogLimit } from "./national-catalog.service.js";

describe("clampCatalogLimit", () => {
  it("default 20", () => {
    expect(clampCatalogLimit()).toBe(20);
    expect(clampCatalogLimit(undefined)).toBe(20);
  });

  it("trunca acima de 50", () => {
    expect(clampCatalogLimit(100)).toBe(50);
    expect(clampCatalogLimit(51)).toBe(50);
  });

  it("piso em 1", () => {
    expect(clampCatalogLimit(0)).toBe(1);
    expect(clampCatalogLimit(-5)).toBe(1);
  });
});
