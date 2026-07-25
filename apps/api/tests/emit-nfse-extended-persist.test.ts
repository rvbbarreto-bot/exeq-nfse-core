import { config } from "dotenv";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { EmitNfseRequest } from "@exeq/shared";
import { emitNfseRequestSchema } from "@exeq/shared";
import { buildApp } from "../src/app.js";
import { closeDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { buildEmitPayload, type QaMasterData } from "./helpers/qa-setup.js";
import {
  createNfIssueDraft,
  getNfIssueDetail,
} from "../src/modules/issuance/nf-issue.service.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

type EmitExtrasRow = {
  tomador_location: string | null;
  intermediary: unknown;
  service_details: unknown;
  values_details: unknown;
  municipal_tax_details: unknown;
  federal_tax_details: unknown;
  approx_tax_strategy: string | null;
  simples_nacional_rate: string | null;
};

const extendedBlocks = {
  tomador_location: "brasil" as const,
  intermediary: {
    location: "brasil" as const,
    document: "52998224725",
    name: "Intermediario PF",
  },
  service_details: {
    service_tax_exception: false,
    incidence_ibge_code: "3504107",
    nbs_code: "115013000",
  },
  values_details: {
    unconditioned_discount_cents: 100,
    conditioned_discount_cents: 0,
  },
  municipal_tax_details: {
    issqn_operation: "tributavel" as const,
    special_tax_regime: "nenhum",
    exigibility_suspended: false,
    issqn_withheld: false,
    municipal_benefit: false,
  },
  federal_tax_details: {
    pis_cofins_situation: "01",
    irrf_cents: 0,
  },
  approx_tax_strategy: "simples_nacional_rate" as const,
  simples_nacional_rate: 6.0,
};

describe("PR7 — persistência jsonb dos blocos emit", () => {
  let md: QaMasterData;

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
    const master = await setupEmissionMasterData(app, login.json().access_token);
    md = {
      token: login.json().access_token,
      tenantId: login.json().tenant_id,
      ...master,
    };
    await app.close();
  }, 90_000);

  afterAll(async () => {
    await restoreSeedPublishedCatalog();
    await closeDb();
  });

  async function readExtras(issueId: string): Promise<EmitExtrasRow> {
    return withTenant(md.tenantId, async (db) => {
      const [row] = await db<EmitExtrasRow[]>`
        SELECT tomador_location, intermediary, service_details, values_details,
               municipal_tax_details, federal_tax_details, approx_tax_strategy,
               simples_nacional_rate::text AS simples_nacional_rate
        FROM exeq_core.nf_issue
        WHERE tenant_id = ${md.tenantId}::uuid AND id = ${issueId}::uuid
      `;
      return row!;
    });
  }

  it("payload mínimo legado: colunas novas ficam NULL (retrocompat)", async () => {
    const input: EmitNfseRequest = {
      ...buildEmitPayload(md, "3504107", `pr7-min-${Date.now()}`),
    };

    const row = await withTenant(md.tenantId, (db) =>
      createNfIssueDraft(db, md.tenantId, input, randomUUID()),
    );

    const extras = await readExtras(row.id);
    expect(extras.tomador_location).toBeNull();
    expect(extras.intermediary).toBeNull();
    expect(extras.service_details).toBeNull();
    expect(extras.values_details).toBeNull();
    expect(extras.municipal_tax_details).toBeNull();
    expect(extras.federal_tax_details).toBeNull();
    expect(extras.approx_tax_strategy).toBeNull();
    expect(extras.simples_nacional_rate).toBeNull();
  });

  it("payload estendido: persiste todos os blocos no nf_issue", async () => {
    const input: EmitNfseRequest = {
      ...buildEmitPayload(md, "3504107", `pr7-full-${Date.now()}`),
      description: "Consultoria PR7",
      ...extendedBlocks,
    };

    const row = await withTenant(md.tenantId, (db) =>
      createNfIssueDraft(db, md.tenantId, input, randomUUID()),
    );

    const extras = await readExtras(row.id);
    expect(extras.tomador_location).toBe("brasil");
    expect(extras.intermediary).toMatchObject(extendedBlocks.intermediary);
    expect(extras.service_details).toMatchObject(extendedBlocks.service_details);
    expect(extras.values_details).toMatchObject(extendedBlocks.values_details);
    expect(extras.municipal_tax_details).toMatchObject(extendedBlocks.municipal_tax_details);
    expect(extras.federal_tax_details).toMatchObject(extendedBlocks.federal_tax_details);
    expect(extras.approx_tax_strategy).toBe("simples_nacional_rate");
    expect(Number(extras.simples_nacional_rate)).toBe(6);

    const detail = await withTenant(md.tenantId, (db) =>
      getNfIssueDetail(db, md.tenantId, row.id),
    );
    expect(detail.tomador_location).toBe("brasil");
    expect(detail.service_details).toMatchObject(extendedBlocks.service_details);
    expect(detail.simples_nacional_rate).toBe(6);
  });

  it("GET /v1/nf/issues/:id devolve blocos persistidos", async () => {
    const input: EmitNfseRequest = {
      ...buildEmitPayload(md, "3504107", `pr7-detail-${Date.now()}`),
      ...extendedBlocks,
    };
    const row = await withTenant(md.tenantId, (db) =>
      createNfIssueDraft(db, md.tenantId, input, randomUUID()),
    );

    const app = await buildApp();
    const detail = await app.inject({
      method: "GET",
      url: `/v1/nf/issues/${row.id}`,
      headers: { authorization: `Bearer ${md.token}` },
    });
    expect(detail.statusCode).toBe(200);
    const body = detail.json();
    expect(body.tomador_location).toBe("brasil");
    expect(body.intermediary).toMatchObject(extendedBlocks.intermediary);
    expect(body.service_details).toMatchObject(extendedBlocks.service_details);
    expect(body.values_details).toMatchObject(extendedBlocks.values_details);
    expect(body.municipal_tax_details).toMatchObject(extendedBlocks.municipal_tax_details);
    expect(body.federal_tax_details).toMatchObject(extendedBlocks.federal_tax_details);
    expect(body.approx_tax_strategy).toBe("simples_nacional_rate");
    expect(body.simples_nacional_rate).toBe(6);
    await app.close();
  });

  it("bloco inválido é rejeitado pelo schema (não chega a persistir)", () => {
    const bad = emitNfseRequestSchema.safeParse({
      ...buildEmitPayload(md, "3504107", `pr7-bad-${Date.now()}`),
      municipal_tax_details: { issqn_operation: "invalido" },
    });
    expect(bad.success).toBe(false);

    const ok = emitNfseRequestSchema.safeParse(
      buildEmitPayload(md, "3504107", `pr7-ok-${Date.now()}`),
    );
    expect(ok.success).toBe(true);
  });
});
