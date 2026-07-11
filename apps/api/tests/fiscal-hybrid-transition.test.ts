process.env.NF_SYNC_PROCESSING = "true";
process.env.FOCUS_MOCK = "true";
process.env.FISCAL_EVENT_BUS_ENABLED = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, getDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { setTenantFeatureFlag } from "../src/modules/fiscal/feature-flags.service.js";
import { findFiscalEvent } from "../src/modules/fiscal/fiscal-event-bus.js";
import { getTaxSnapshotByIssueId } from "../src/modules/fiscal/tax-snapshot.service.js";
import { setFocusClient, MockFocusClient } from "../src/modules/integration/focus/focus-client.js";
import { getRedisConnection } from "../src/workers/queues.js";
import { FISCAL_DOMAIN_EVENTS_STREAM } from "../src/modules/fiscal/fiscal-event-bus.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("RFC-0020 Marco 2028 — emissão híbrida piloto + event bus v1", () => {
  let token: string;
  let tenantId: string;
  let adminUserId: string;
  let providerId: string;
  let customerId: string;
  let serviceId: string;

  beforeAll(async () => {
    setFocusClient(new MockFocusClient());
    await runMigrations();
    await runSeed();
    await restoreSeedPublishedCatalog();

    try {
      const redis = getRedisConnection();
      await redis.del(FISCAL_DOMAIN_EVENTS_STREAM);
    } catch {
      // Redis opcional em ambientes sem infra
    }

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

    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_PREVIEW_TAX", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", true, adminUserId);
    });

    await app.close();
  }, 90_000);

  afterAll(async () => {
    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", false, adminUserId);
    });
    setFocusClient(null);
    await closeDb();
  });

  it("emissão híbrida 2027 autoriza com snapshot engine hybrid", async () => {
    const app = await buildApp();
    const idempotencyKey = `hybrid-2028-${Date.now()}`;

    const emit = await app.inject({
      method: "POST",
      url: "/v1/nf/issues",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        idempotency_key: idempotencyKey,
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2027-06-15",
        amount_cents: 400,
      },
    });

    expect(emit.statusCode).toBe(202);
    const issueId = emit.json().issue_id as string;
    expect(emit.json().status).toBe("authorized");

    const snapshot = await withTenant(tenantId, (db) =>
      getTaxSnapshotByIssueId(db, tenantId, issueId),
    );
    expect(snapshot?.engine).toBe("hybrid");

    const [resolvedRow] = await withTenant(tenantId, (db) =>
      db<{ resolved_taxes: Record<string, unknown> }[]>`
        SELECT resolved_taxes FROM exeq_fiscal.tax_snapshot
        WHERE tenant_id = ${tenantId}::uuid AND nf_issue_id = ${issueId}::uuid
      `,
    );
    const taxes = resolvedRow!.resolved_taxes as {
      iss: { amount_cents: number };
      ibs: { amount_cents: number };
      cbs: { amount_cents: number };
    };
    expect(taxes.iss.amount_cents).toBe(200);
    expect(taxes.ibs.amount_cents).toBe(10);
    expect(taxes.cbs.amount_cents).toBe(90);

    await app.close();
  });

  it("event bus v1 publica fiscal.nf.authorized após emissão", async () => {
    const app = await buildApp();
    const idempotencyKey = `evt-bus-${Date.now()}`;

    const emit = await app.inject({
      method: "POST",
      url: "/v1/nf/issues",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        idempotency_key: idempotencyKey,
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2027-06-15",
        amount_cents: 400,
      },
    });

    expect(emit.statusCode).toBe(202);
    const issueId = emit.json().issue_id as string;

    const event = await findFiscalEvent(
      "fiscal.nf.authorized",
      (p) => p.nf_issue_id === issueId,
    );
    expect(event).not.toBeNull();
    expect(event!.payload.engine).toBe("hybrid");
    expect(event!.payload.tenant_id).toBe(tenantId);
    expect(event!.payload.ibge_code).toBe("3504107");

    await app.close();
  });

  it("event bus v1 publica fiscal.tax.preview_failed em regra inexistente", async () => {
    const app = await buildApp();

    const res = await app.inject({
      method: "POST",
      url: "/v1/fiscal/preview",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "9999999",
        competence_date: "2027-06-15",
        amount_cents: 400,
      },
    });

    expect(res.statusCode).toBe(422);

    const event = await findFiscalEvent(
      "fiscal.tax.preview_failed",
      (p) => p.tenant_id === tenantId && p.error === "TAX_RULE_NOT_FOUND",
    );
    expect(event).not.toBeNull();

    await app.close();
  });
});
