import { describe, expect, it } from "vitest";
import {
  ChannelBusinessError,
  buildBusinessErrorMessage,
  extractBusinessError,
} from "@exeq/shared";

describe("channel-business-error", () => {
  it("extractBusinessError reconhece INVALID_DOCUMENT", () => {
    const err = extractBusinessError(new Error("INVALID_DOCUMENT"));
    expect(err?.code).toBe("INVALID_DOCUMENT");
  });

  it("buildBusinessErrorMessage para documento inválido", () => {
    const msg = buildBusinessErrorMessage(new ChannelBusinessError("INVALID_DOCUMENT"));
    expect(msg).toContain("CPF ou CNPJ inválido");
  });

  it("ChannelBusinessError preserva código", () => {
    const err = new ChannelBusinessError("SERVICE_NOT_FOUND");
    expect(err.code).toBe("SERVICE_NOT_FOUND");
    expect(extractBusinessError(err)?.code).toBe("SERVICE_NOT_FOUND");
  });
});
