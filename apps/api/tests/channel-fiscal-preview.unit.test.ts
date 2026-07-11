import { describe, expect, it, vi } from "vitest";

vi.mock("../src/modules/fiscal/feature-flags.service.js", () => ({
  isFeatureEnabled: vi.fn().mockResolvedValue(false),
}));

vi.mock("../src/config/env.js", () => ({
  env: { FISCAL_PREVIEW_FORCE_ENABLED: false },
}));

import { runChannelFiscalPreview } from "../src/modules/channel/channel-fiscal-preview.service.js";

describe("channel-fiscal-preview.service", () => {
  it("retorna não bloqueado quando FEATURE_PREVIEW_TAX desligada", async () => {
    const result = await runChannelFiscalPreview({} as never, "tenant", {
      provider_id: "00000000-0000-4000-8000-000000000001",
      service_id: "00000000-0000-4000-8000-000000000002",
      ibge_code: "3504107",
      competence_date: "2026-06-01",
      amount_cents: 10000,
    });
    expect(result.blocked).toBe(false);
    expect(result.summary).toBeUndefined();
  });
});
