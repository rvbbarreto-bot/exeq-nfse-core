import { describe, expect, it } from "vitest";
import { isValidNfArtifactContent } from "../src/modules/issuance/nf-artifact-content.js";

describe("isValidNfArtifactContent", () => {
  it("accepts PDF magic bytes", () => {
    expect(isValidNfArtifactContent("pdf", Buffer.from("%PDF-1.4\n"))).toBe(true);
  });

  it("rejects JSON stored as PDF", () => {
    expect(isValidNfArtifactContent("pdf", Buffer.from('{"cnpj_prestador":"1"}'))).toBe(false);
  });

  it("accepts XML prefix", () => {
    expect(isValidNfArtifactContent("xml", Buffer.from('<?xml version="1.0"?><NFSe/>'))).toBe(true);
  });
});
