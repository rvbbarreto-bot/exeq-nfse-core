process.env.FOCUS_MOCK = "true";
process.env.FISCAL_EVENT_BUS_ENABLED = "true";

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
import {
  createDraftCatalog,
  listCatalogRules,
  publishCatalog,
  updatePublishChecklist,
} from "../src/modules/fiscal/catalog.service.js";
import { findFiscalEvent, FISCAL_DOMAIN_EVENTS_STREAM } from "../src/modules/fiscal/fiscal-event-bus.js";
import { resolveTaxParams } from "../src/modules/fiscal/tax-resolve.service.js";
import { createTaxSnapshot } from "../src/modules/fiscal/tax-snapshot.service.js";
import { hashPayload } from "../src/modules/issuance/nf-issue.service.js";
import { getRedisConnection } from "../src/workers/queues.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("RFC-0020 Marco 2029 — rollback catálogo + split payment", () => {
  let adminToken: string;
  let tenantId: string;
  let adminUserId: string;
  let seedCatalogId: string;

  beforeAll(async () => {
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

    seedCatalogId = await withTenant(tenantId, async (db) => {
      const [row] = await db<{ id: string }[]>`
        SELECT id FROM exeq_core.tax_rule_catalogs
        WHERE tenant_id = ${tenantId}::uuid AND status = 'published'
        ORDER BY version ASC
        LIMIT 1
      `;
      return row!.id;
    });

    await app.close();
  }, 90_000);

  afterAll(async () => {
    await restoreSeedPublishedCatalog();
    await closeDb();
  });

  async function publishSecondCatalogVersion(): Promise<{ v1Id: string; v2Id: string }> {
    return withTenant(tenantId, async (db) => {
      const v1Id = seedCatalogId;
      const draft = await createDraftCatalog(db, tenantId);
      const v2Id = draft!.id as string;

      const [sampleRule] = await listCatalogRules(db, tenantId, v1Id);
      if (sampleRule) {
        await db`
          INSERT INTO exeq_core.municipal_tax_rules (
            tenant_id, catalog_id, fiscal_profile_id,
            ibge_code, municipio_nome, uf, service_code, service_description, tax_regime,
            iss_rate, iss_retained, irrf_rate, pis_rate, cofins_rate, csll_rate,
            simples_codigo_tributacao, valid_from, valid_to, priority, observacao_contador
          )
          SELECT
            ${tenantId}::uuid, ${v2Id}::uuid, fiscal_profile_id,
            ibge_code, municipio_nome, uf, service_code, service_description, tax_regime,
            iss_rate, iss_retained, irrf_rate, pis_rate, cofins_rate, csll_rate,
            simples_codigo_tributacao, valid_from, valid_to, priority, observacao_contador
          FROM exeq_core.municipal_tax_rules
          WHERE tenant_id = ${tenantId}::uuid AND catalog_id = ${v1Id}::uuid
          LIMIT 1
        `;
      }

      await updatePublishChecklist(db, tenantId, v2Id, {
        csv_validated: true,
        rules_reviewed: true,
        validado_contador: true,
        terms_accepted: true,
      });

      await publishCatalog(db, tenantId, v2Id, { publishedByUserId: adminUserId });
      return { v1Id, v2Id };
    });
  }

  it("migration 0022 — coluna split_payment em tax_snapshot", async () => {
    const db = getDb();
    const [row] = await db<{ ok: number }[]>`
      SELECT 1 AS ok FROM information_schema.columns
      WHERE table_schema = 'exeq_fiscal'
        AND table_name = 'tax_snapshot'
        AND column_name = 'split_payment'
    `;
    expect(row?.ok).toBe(1);
  });

  it("rollback E2E — republica versão superseded + publish_history", async () => {
    const { v1Id, v2Id } = await publishSecondCatalogVersion();

    const app = await buildApp();
    const rollback = await app.inject({
      method: "POST",
      url: `/v1/fiscal/catalogs/${v1Id}/rollback`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "PO marco 2029 — teste rollback" },
    });
    expect(rollback.statusCode).toBe(200);
    expect(rollback.json().status).toBe("published");
    expect(rollback.json().id).toBe(v1Id);

    const v2 = await app.inject({
      method: "GET",
      url: `/v1/fiscal/catalogs/${v2Id}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(v2.json().status).toBe("superseded");

    const history = await app.inject({
      method: "GET",
      url: `/v1/fiscal/catalogs/${v1Id}/publish-history`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(history.statusCode).toBe(200);
    const rolledBack = history.json().items.find(
      (item: { action: string }) => item.action === "rolled_back",
    );
    expect(rolledBack).toBeDefined();

    await app.close();
  });

  it("event bus v1 publica fiscal.catalog.rolled_back", async () => {
    const { v1Id } = await publishSecondCatalogVersion();

    const app = await buildApp();
    const rollback = await app.inject({
      method: "POST",
      url: `/v1/fiscal/catalogs/${v1Id}/rollback`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { reason: "event bus rollback" },
    });
    expect(rollback.statusCode).toBe(200);

    const event = await findFiscalEvent(
      "fiscal.catalog.rolled_back",
      (p) => p.to_catalog_id === v1Id && p.tenant_id === tenantId,
    );
    expect(event).not.toBeNull();
    expect(event!.payload.from_catalog_version).toBeGreaterThan(
      event!.payload.to_catalog_version as number,
    );

    await app.close();
  });

  it("snapshot híbrido persiste split_payment sandbox v1", async () => {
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

    const snapshotId = await withTenant(tenantId, async (db) => {
      const [issue] = await db<{ id: string }[]>`
        INSERT INTO exeq_core.nf_issue (
          tenant_id, status, idempotency_key, correlation_id, provider_id, customer_id, service_id,
          ibge_code, competence_date, amount_cents
        )
        SELECT ${tenantId}::uuid, 'draft', 'marco2029-split-' || gen_random_uuid()::text,
               gen_random_uuid(), p.id, c.id, s.id,
               '3504107', '2027-06-15'::date, 10000
        FROM exeq_core.providers p
        CROSS JOIN exeq_core.customers c
        CROSS JOIN exeq_core.service_catalog_items s
        WHERE p.tenant_id = ${tenantId}::uuid
        LIMIT 1
        RETURNING id
      `;

      const snapshot = await createTaxSnapshot(db, {
        tenantId,
        nfIssueId: issue!.id,
        tax,
        amountCents: 10000,
        payloadHash: hashPayload({ marco2029: "split" }),
        competenceDate: "2027-06-15",
        municipioDestinoIbge: "3504107",
      });
      return snapshot.id;
    });

    const [row] = await withTenant(tenantId, (db) =>
      db<{ split_payment: unknown }[]>`
        SELECT split_payment FROM exeq_fiscal.tax_snapshot WHERE id = ${snapshotId}::uuid
      `,
    );

    const split = parseSplitPaymentV1(row!.split_payment);
    expect(split.status).toBe("sandbox");
    expect(split.total_cents).toBe(300);
    expect(split.allocations).toHaveLength(3);

    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_TRANSITION_MODE", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_IBS", false, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_CBS", false, adminUserId);
    });
  });
});
