process.env.FOCUS_MOCK = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, getDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { setTenantFeatureFlag } from "../src/modules/fiscal/feature-flags.service.js";
import {
  countLegislationVersions,
  countTaxRateEntries,
  loadTransitionRates,
  resolveLegislationForCompetence,
} from "../src/modules/fiscal/legislation.service.js";
import { resolveTaxParams } from "../src/modules/fiscal/tax-resolve.service.js";
import { createTaxSnapshot } from "../src/modules/fiscal/tax-snapshot.service.js";
import { hashPayload } from "../src/modules/issuance/nf-issue.service.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("RFC-0020 Sprint 2 — fiscal-engine + TransitionStrategy", () => {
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

  afterEach(async () => {
    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", false, adminUserId);
    });
  });

  it("migration 0020 — legislation_versions transição + tax_rate_entries", async () => {
    const db = getDb();
    const legCount = await countLegislationVersions(db);
    expect(legCount).toBeGreaterThanOrEqual(3);

    const rateCount = await countTaxRateEntries(db);
    expect(rateCount).toBeGreaterThanOrEqual(6);

    const leg2027 = await resolveLegislationForCompetence(db, "2027-06-15");
    expect(leg2027.code).toBe("TRANSITION-2027-v1");

    const rates = await loadTransitionRates(db, leg2027.code);
    expect(rates.ibs_rate).toBeCloseTo(0.001);
    expect(rates.cbs_rate).toBeCloseTo(0.009);
  });

  it("preview híbrido 2027 retorna ISS + IBS + CBS", async () => {
    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", true, adminUserId);
    });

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
        competence_date: "2027-06-15",
        amount_cents: 400,
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.engine).toBe("hybrid");
    expect(body.tax_breakdown.iss_amount_cents).toBe(200);
    expect(body.tax_breakdown.ibs?.amount_cents).toBe(10);
    expect(body.tax_breakdown.cbs?.amount_cents).toBe(90);

    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", false, adminUserId);
    });
    await app.close();
  });

  it("snapshot híbrido persiste engine hybrid e resolved_taxes IBS/CBS", async () => {
    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", true, adminUserId);
    });

    const tax = await withTenant(tenantId, (db) =>
      resolveTaxParams(db, tenantId, {
        ibge_code: "3504107",
        service_code: "1.01",
        tax_regime: "simples_nacional",
        competence_date: "2027-06-15",
      }),
    );

    const snapshot = await withTenant(tenantId, async (db) => {
      const [issue] = await db<{ id: string }[]>`
        INSERT INTO exeq_core.nf_issue (
          tenant_id, status, idempotency_key, correlation_id, provider_id, customer_id, service_id,
          ibge_code, competence_date, amount_cents
        )
        SELECT ${tenantId}::uuid, 'draft', 'sprint2-hybrid-' || gen_random_uuid()::text,
               gen_random_uuid(), p.id, c.id, s.id,
               '3504107', '2027-06-15'::date, 10000
        FROM exeq_core.providers p
        CROSS JOIN exeq_core.customers c
        CROSS JOIN exeq_core.service_catalog_items s
        WHERE p.tenant_id = ${tenantId}::uuid
        LIMIT 1
        RETURNING id
      `;

      return createTaxSnapshot(db, {
        tenantId,
        nfIssueId: issue!.id,
        tax,
        amountCents: 10000,
        payloadHash: hashPayload({ sprint2: "hybrid" }),
        competenceDate: "2027-06-15",
        municipioDestinoIbge: "3504107",
      });
    });

    expect(snapshot.engine).toBe("hybrid");

    const [row] = await withTenant(tenantId, (db) => db<{ resolved_taxes: Record<string, unknown> }[]>`
      SELECT resolved_taxes FROM exeq_fiscal.tax_snapshot WHERE id = ${snapshot.id}::uuid
    `);
    const resolved = row!.resolved_taxes as {
      iss: { amount_cents: number };
      ibs: { amount_cents: number };
      cbs: { amount_cents: number };
    };
    expect(resolved.iss.amount_cents).toBe(200);
    expect(resolved.ibs.amount_cents).toBe(10);
    expect(resolved.cbs.amount_cents).toBe(90);

    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", false, adminUserId);
    });
  });

  it("transition flag off em 2027 mantém iss_legacy no preview", async () => {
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
        competence_date: "2027-06-15",
        amount_cents: 400,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().engine).toBe("iss_legacy");
    expect(res.json().tax_breakdown.ibs).toBeUndefined();
    await app.close();
  });
});
