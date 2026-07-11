import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, getDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { resolveTaxParams } from "../src/modules/fiscal/tax-resolve.service.js";
import { createTaxSnapshot } from "../src/modules/fiscal/tax-snapshot.service.js";
import { hashPayload } from "../src/modules/issuance/nf-issue.service.js";

config({ path: path.resolve(process.cwd(), "../../.env") });
config({ path: path.resolve(process.cwd(), ".env") });

describe("RFC-0020 Sprint 0 — fundação fiscal", () => {
  let tenantId: string;
  let token: string;

  beforeAll(async () => {
    await runMigrations();
    await runSeed();
    await restoreSeedPublishedCatalog();

    const db = getDb();
    const tenants = await db<{ id: string }[]>`
      SELECT id FROM exeq_core.tenants WHERE slug = 'piloto-sp' LIMIT 1
    `;
    tenantId = tenants[0]!.id;

    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "admin@piloto.local", password: "changeme" },
    });
    token = login.json().access_token as string;
    await app.close();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("migration 0019 — schema exeq_fiscal e flags seed", async () => {
    const db = getDb();
    const [schema] = await db<{ ok: number }[]>`
      SELECT 1 AS ok FROM information_schema.schemata WHERE schema_name = 'exeq_fiscal'
    `;
    expect(schema?.ok).toBe(1);

    const flags = await withTenant(tenantId, (tx) => tx`
      SELECT flag_key, enabled FROM exeq_core.tenant_feature_flags
      WHERE tenant_id = ${tenantId}::uuid
      ORDER BY flag_key
    `);
    expect(flags.length).toBeGreaterThanOrEqual(5);
    expect(flags.every((f) => f.enabled === false)).toBe(true);
  });

  it("tax_snapshot append-only — INSERT ok, UPDATE bloqueado", async () => {
    const db = getDb();
    const tax = await withTenant(tenantId, (tx) =>
      resolveTaxParams(tx, tenantId, {
        ibge_code: "3504107",
        service_code: "1.01",
        tax_regime: "simples_nacional",
        competence_date: "2026-06-01",
      }),
    );

    const [issue] = await withTenant(tenantId, (tx) => tx`
      INSERT INTO exeq_core.nf_issue (
        tenant_id, idempotency_key, status, provider_id, customer_id, service_id,
        ibge_code, competence_date, amount_cents, correlation_id
      )
      SELECT
        ${tenantId}::uuid,
        ${`sprint0-${Date.now()}`},
        'draft',
        p.id,
        c.id,
        s.id,
        '3504107',
        '2026-06-01'::date,
        100,
        gen_random_uuid()
      FROM exeq_core.providers p
      CROSS JOIN exeq_core.customers c
      CROSS JOIN exeq_core.service_catalog_items s
      WHERE p.tenant_id = ${tenantId}::uuid
      LIMIT 1
      RETURNING id
    `);

    const payloadHash = hashPayload({ test: true });
    const snapshot = await withTenant(tenantId, (tx) =>
      createTaxSnapshot(tx, {
        tenantId,
        nfIssueId: issue!.id as string,
        tax,
        amountCents: 15000,
        payloadHash,
        competenceDate: "2026-06-01",
        municipioDestinoIbge: "3504107",
      }),
    );

    expect(snapshot.engine).toBe("iss_legacy");
    expect(snapshot.payload_hash).toHaveLength(64);

    await expect(
      withTenant(tenantId, (tx) => tx`
        UPDATE exeq_fiscal.tax_snapshot SET engine = 'hack' WHERE id = ${snapshot.id}::uuid
      `),
    ).rejects.toThrow(/append-only|permission denied/i);
  });

  it("GET /v1/fiscal/feature-flags retorna flags do tenant", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/v1/fiscal/feature-flags",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as { items: { flag_key: string; enabled: boolean }[] };
    expect(body.items.some((i) => i.flag_key === "FEATURE_IBS")).toBe(true);
    await app.close();
  });
});
