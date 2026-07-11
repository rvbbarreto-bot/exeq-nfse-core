process.env.NF_SYNC_PROCESSING = "true";
process.env.FOCUS_MOCK = "true";
process.env.FISCAL_EVENT_BUS_ENABLED = "true";
process.env.FISCAL_APURACAO_ENABLED = "true";
process.env.FISCAL_APURACAO_SYNC_PROCESSING = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseSplitPaymentV1 } from "@exeq/shared";
import { buildApp } from "../src/app.js";
import { closeDb, getDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { setTenantFeatureFlag } from "../src/modules/fiscal/feature-flags.service.js";
import { findFiscalEvent, FISCAL_DOMAIN_EVENTS_STREAM } from "../src/modules/fiscal/fiscal-event-bus.js";
import { setFocusClient, MockFocusClient } from "../src/modules/integration/focus/focus-client.js";
import { getRedisConnection } from "../src/workers/queues.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

async function resetHybridFlags(tenantId: string, userId: string): Promise<void> {
  await withTenant(tenantId, async (db) => {
    for (const flag of [
      "FEATURE_TRANSITION_MODE",
      "FEATURE_IBS",
      "FEATURE_CBS",
    ] as const) {
      await setTenantFeatureFlag(db, tenantId, flag, false, userId);
    }
  });
}

describe("RFC-0020 Marco 2030–2031 — migração tenant + apuração assíncrona", () => {
  let adminToken: string;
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
      // Redis opcional
    }

    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "admin@piloto.local", password: "changeme" },
    });
    adminToken = login.json().access_token;
    tenantId = login.json().tenant_id;
    adminUserId = login.json().user.id;
    const md = await setupEmissionMasterData(app, adminToken);
    providerId = md.providerId;
    customerId = md.customerId;
    serviceId = md.serviceId;
    await app.close();
  }, 90_000);

  afterAll(async () => {
    await resetHybridFlags(tenantId, adminUserId);
    setFocusClient(null);
    await closeDb();
  });

  it("migration 0023 — tenant_transition_migrations + tax_settlement", async () => {
    const db = getDb();
    for (const table of ["tenant_transition_migrations", "tax_settlement"]) {
      const [row] = await db<{ ok: number }[]>`
        SELECT 1 AS ok FROM information_schema.tables
        WHERE table_schema = 'exeq_fiscal' AND table_name = ${table}
      `;
      expect(row?.ok).toBe(1);
    }
  });

  it("POST migrate-hybrid habilita flags e registra migração", async () => {
    await resetHybridFlags(tenantId, adminUserId);

    const app = await buildApp();
    const migrate = await app.inject({
      method: "POST",
      url: "/v1/fiscal/tenants/migrate-hybrid",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        competence_from: "2027-01-01",
        reason: "PO marco 2030 piloto",
      },
    });
    expect(migrate.statusCode).toBe(201);
    expect(migrate.json().target_engine).toBe("hybrid");
    expect(migrate.json().flags_enabled.FEATURE_IBS).toBe(true);

    const flags = await app.inject({
      method: "GET",
      url: "/v1/fiscal/feature-flags",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    const byKey = Object.fromEntries(flags.json().items.map((i: { flag_key: string; enabled: boolean }) => [i.flag_key, i.enabled]));
    expect(byKey.FEATURE_TRANSITION_MODE).toBe(true);
    expect(byKey.FEATURE_IBS).toBe(true);
    expect(byKey.FEATURE_CBS).toBe(true);

    const event = await findFiscalEvent(
      "fiscal.tenant.migrated_hybrid",
      (p) => p.tenant_id === tenantId,
    );
    expect(event).not.toBeNull();

    await app.close();
  });

  it("emissão autorizada registra apuração com split_payment", async () => {
    const app = await buildApp();

    await app.inject({
      method: "POST",
      url: "/v1/fiscal/tenants/migrate-hybrid",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { competence_from: "2027-01-01", reason: "apuracao test" },
    });

    const emit = await app.inject({
      method: "POST",
      url: "/v1/nf/issues",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        idempotency_key: `marco2030-${Date.now()}`,
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2027-06-15",
        amount_cents: 400,
      },
    });

    expect(emit.statusCode).toBe(202);
    expect(emit.json().status).toBe("authorized");
    const issueId = emit.json().issue_id as string;

    const settlement = await app.inject({
      method: "GET",
      url: `/v1/fiscal/settlements/by-issue/${issueId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(settlement.statusCode).toBe(200);
    expect(settlement.json().status).toBe("registered");
    expect(settlement.json().engine).toBe("hybrid");

    const split = parseSplitPaymentV1(settlement.json().split_payment);
    expect(split.total_cents).toBe(300);

    const list = await app.inject({
      method: "GET",
      url: "/v1/fiscal/settlements?status=registered&limit=5",
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(list.json().items.some((i: { nf_issue_id: string }) => i.nf_issue_id === issueId)).toBe(true);

    const event = await findFiscalEvent(
      "fiscal.settlement.registered",
      (p) => p.nf_issue_id === issueId,
    );
    expect(event).not.toBeNull();

    await app.close();
  });

  it("apuração idempotente — segunda chamada não duplica registro", async () => {
    const issueId = await withTenant(tenantId, async (db) => {
      const { registerTaxSettlementFromAuthorization } = await import(
        "../src/modules/fiscal/tax-settlement.service.js"
      );
      const [issue] = await db<{ id: string }[]>`
        SELECT id FROM exeq_core.nf_issue
        WHERE tenant_id = ${tenantId}::uuid AND status = 'authorized'
        ORDER BY created_at DESC
        LIMIT 1
      `;
      const id = issue!.id;
      await registerTaxSettlementFromAuthorization(db, tenantId, id);
      await registerTaxSettlementFromAuthorization(db, tenantId, id);
      const [count] = await db<{ count: string }[]>`
        SELECT COUNT(*)::text AS count FROM exeq_fiscal.tax_settlement
        WHERE tenant_id = ${tenantId}::uuid AND nf_issue_id = ${id}::uuid
      `;
      expect(Number(count!.count)).toBe(1);
      return id;
    });
    expect(issueId).toBeTruthy();
  });
});
