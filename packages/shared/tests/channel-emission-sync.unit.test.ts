import { describe, expect, it } from "vitest";
import { resolveChannelEmitSyncPollOptions } from "../src/channel-emission-sync.js";

describe("resolveChannelEmitSyncPollOptions", () => {
  it("usa poll curto em test", () => {
    expect(resolveChannelEmitSyncPollOptions({
      nodeEnv: "test",
      focusMock: false,
      focusBaseUrl: "https://api.focusnfe.com.br",
    })).toEqual({ maxPolls: 5, delayMs: 0 });
  });

  it("usa janela longa em Focus produção real", () => {
    expect(resolveChannelEmitSyncPollOptions({
      nodeEnv: "development",
      focusMock: false,
      focusBaseUrl: "https://api.focusnfe.com.br",
      exeqFocusProfile: "production",
    })).toEqual({ maxPolls: 48, delayMs: 5000 });
  });

  it("usa poll padrão homolog mock", () => {
    expect(resolveChannelEmitSyncPollOptions({
      nodeEnv: "development",
      focusMock: true,
      focusBaseUrl: "https://homologacao.focusnfe.com.br",
    })).toEqual({ maxPolls: 20, delayMs: 3000 });
  });
});
