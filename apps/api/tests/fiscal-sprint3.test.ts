process.env.FOCUS_MOCK = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { buildApp } from "../src/app.js";
import { closeDb, getDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed, ensurePilotAccountant } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { setTenantFeatureFlag } from "../src/modules/fiscal/feature-flags.service.js";
import {
  listCatalogApprovals,
  registerCatalogApproval,
} from "../src/modules/fiscal/catalog-approval.service.js";
import { createDraftCatalog } from "../src/modules/fiscal/catalog.service.js";
import { processChannelInbound } from "../src/modules/channel/process-channel-inbound.use-case.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("RFC-0020 Sprint 3 — integração portal + canal", () => {
  let adminToken: string;
  let accountantToken: string;
  let tenantId: string;
  let adminUserId: string;
  let accountantUserId: string;

  beforeAll(async () => {
    await runMigrations();
    await runSeed();
    await restoreSeedPublishedCatalog();
    await ensurePilotAccountant(getDb());

    const app = await buildApp();

    const adminLogin = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "admin@piloto.local", password: "changeme" },
    });
    adminToken = adminLogin.json().access_token;
    tenantId = adminLogin.json().tenant_id;
    adminUserId = adminLogin.json().user.id;

    const accountantLogin = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "contador@piloto.local", password: "changeme" },
    });
    expect(accountantLogin.statusCode).toBe(200);
    accountantToken = accountantLogin.json().access_token;
    accountantUserId = accountantLogin.json().user.id;

    await withTenant(tenantId, async (db) => {
      await setTenantFeatureFlag(db, tenantId, "FEATURE_ACCOUNTANT_PORTAL", true, adminUserId);
      await setTenantFeatureFlag(db, tenantId, "FEATURE_PREVIEW_TAX", true, adminUserId);
    });

    await app.close();
  }, 60_000);

  afterAll(async () => {
    await closeDb();
  });

  it("migration 0021 — tax_catalog_approvals existe", async () => {
    const db = getDb();
    const [row] = await db<{ ok: number }[]>`
      SELECT 1 AS ok FROM information_schema.tables
      WHERE table_schema = 'exeq_core' AND table_name = 'tax_catalog_approvals'
    `;
    expect(row?.ok).toBe(1);
  });

  it("contador assina gates e checklist efetivo atualiza", async () => {
    const catalogId = await withTenant(tenantId, (db) =>
      createDraftCatalog(db, tenantId).then((c) => c.id as string),
    );

    await withTenant(tenantId, async (db) => {
      for (const gate of ["csv_validated", "rules_reviewed", "validado_contador"] as const) {
        await registerCatalogApproval(
          db,
          tenantId,
          catalogId,
          gate,
          accountantUserId,
          `Sprint3 test ${gate}`,
        );
      }
    });

    const approvals = await withTenant(tenantId, (db) =>
      listCatalogApprovals(db, tenantId, catalogId),
    );
    expect(approvals).toHaveLength(3);
    expect(approvals.every((a) => a.signature_ref.length === 64)).toBe(true);

    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: `/v1/fiscal/catalogs/${catalogId}/approvals`,
      headers: { authorization: `Bearer ${accountantToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().checklist.validado_contador).toBe(true);
    await app.close();
  });

  it("403 — admin não assina gate validado_contador (somente contador)", async () => {
    const catalogId = await withTenant(tenantId, (db) =>
      createDraftCatalog(db, tenantId).then((c) => c.id as string),
    );

    const app = await buildApp();
    const operatorLogin = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "admin@piloto.local", password: "changeme" },
    });
    const token = operatorLogin.json().access_token;

    const res = await app.inject({
      method: "POST",
      url: `/v1/fiscal/catalogs/${catalogId}/approvals`,
      headers: { authorization: `Bearer ${token}` },
      payload: { gate_id: "validado_contador" },
    });
    expect(res.statusCode).toBe(403);
    await app.close();
  });

  it("canal WhatsApp inclui prévia tributária antes de CONFIRMAR", async () => {
    const app = await buildApp();
    const md = await setupEmissionMasterData(app, adminToken);

    const labeled =
      "Cliente: Tomador Homologacao\n" +
      "Documento: 52998224725\n" +
      "Valor: R$ 150,00\n" +
      "Descrição: Servico teste sprint3\n" +
      "Data da prestação: 01/06/2026\n" +
      "Código do serviço: 1.01\n" +
      "Cidade da prestação: Atibaia\n" +
      "Logradouro do tomador: Rua Homolog\n" +
      "Numero do tomador: 100\n" +
      "Bairro do tomador: Centro\n" +
      "CEP do tomador: 12940000\n" +
      "Codigo IBGE municipio tomador: 3504107";

    const result = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: "+5511999990001",
          message_id: `sprint3-preview-${Date.now()}`,
          text: labeled,
        },
        randomUUID(),
      ),
    );

    expect(result.reply_text).toContain("Prévia tributária");
    expect(result.reply_text).toContain("CONFIRMAR");
    expect(result.emitted).toBe(false);

    await app.close();
  });
});
