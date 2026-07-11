process.env.FOCUS_MOCK = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { setTenantFeatureFlag } from "../src/modules/fiscal/feature-flags.service.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("RFC-0020 Sprint 1 — preview fiscal", () => {
  let token: string;
  let tenantId: string;
  let adminUserId: string;
  let providerId: string;
  let customerId: string;
  let serviceId: string;

  beforeAll(async () => {
    await runMigrations();
    await runSeed();
    await restoreSeedPublishedCatalog();

    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "admin@piloto.local", password: "changeme" },
    });
    token = login.json().access_token;
    tenantId = login.json().tenant_id;
    adminUserId = login.json().user.id;
    const md = await setupEmissionMasterData(app, token);
    providerId = md.providerId;
    customerId = md.customerId;
    serviceId = md.serviceId;

    await withTenant(tenantId, (db) =>
      setTenantFeatureFlag(db, tenantId, "FEATURE_PREVIEW_TAX", true, adminUserId),
    );
    await app.close();
  }, 60_000);

  afterAll(async () => {
    await closeDb();
  });

  it("POST /v1/fiscal/preview retorna breakdown ISS", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/fiscal/preview",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2026-06-01",
        amount_cents: 400,
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ready_to_emit).toBe(true);
    expect(body.engine).toBe("iss_legacy");
    expect(body.nfse_provider_kind).toBe("focus_nacional");
    expect(body.tax_breakdown.iss_amount_cents).toBeGreaterThan(0);
    expect(body.provider_preview.adapter_ok).toBe(true);
    expect(body.provider_preview.focus_payload_sample).toBeTruthy();
    await app.close();
  });

  it("403 quando FEATURE_PREVIEW_TAX desligada", async () => {
    await withTenant(tenantId, (db) =>
      setTenantFeatureFlag(db, tenantId, "FEATURE_PREVIEW_TAX", false, adminUserId),
    );

    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/fiscal/preview",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2026-06-01",
        amount_cents: 400,
      },
    });

    expect(res.statusCode).toBe(403);
    expect(res.json().flag).toBe("FEATURE_PREVIEW_TAX");

    await withTenant(tenantId, (db) =>
      setTenantFeatureFlag(db, tenantId, "FEATURE_PREVIEW_TAX", true, adminUserId),
    );
    await app.close();
  });

  it("INfseProvider.validate exposto via Focus", async () => {
    const { FocusNfseProvider } = await import(
      "../src/modules/integration/nfse/focus/focus-nfse.provider.js"
    );
    const { validateNfsePayload } = await import(
      "../src/modules/integration/nfse/nfse-provider.validation.js"
    );
    const provider = new FocusNfseProvider();
    expect(typeof provider.validate).toBe("function");
    expect(typeof provider.preview).toBe("function");
    expect(typeof validateNfsePayload).toBe("function");
  });
});
