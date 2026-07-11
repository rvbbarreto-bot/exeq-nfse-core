process.env.FOCUS_MOCK = "true";
process.env.RECEITA_DAS_MOCK = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

function uniqueCompetencia(): string {
  const tick = Date.now();
  const year = 2020 + (tick % 50);
  const month = String((Math.floor(tick / 1000) % 12) + 1).padStart(2, "0");
  return `${year}-${month}`;
}

describe("Merge DAS Fase 2 — PDF + pagamento", () => {
  let adminToken: string;
  let tenantId: string;
  let providerId: string;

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
    adminToken = login.json().access_token;
    tenantId = login.json().tenant_id;

    const [provider] = await withTenant(tenantId, (db) =>
      db<{ id: string }[]>`
        SELECT id FROM exeq_core.providers WHERE tenant_id = ${tenantId}::uuid LIMIT 1
      `,
    );
    providerId = provider!.id;
  }, 60_000);

  afterAll(async () => {
    await closeDb();
  });

  async function emitGuia() {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/das/emitir",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        provider_id: providerId,
        tipo_guia: "DAS",
        competencia: uniqueCompetencia(),
        idempotency_key: `fase2-${Date.now()}-${Math.random()}`,
      },
    });
    expect(res.statusCode).toBe(201);
    return res.json().guia as { id: string; valor_total: number; pdf_storage_key: string };
  }

  it("GET /v1/das/guias/:id/pdf/download retorna PDF apos emissao", async () => {
    const guia = await emitGuia();
    expect(guia.pdf_storage_key).toBeTruthy();

    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: `/v1/das/guias/${guia.id}/pdf/download`,
      headers: { authorization: `Bearer ${adminToken}` },
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("application/pdf");
    expect(res.rawPayload.length).toBeGreaterThan(10);
  });

  it("POST /v1/das/guias/:id/pagamentos marca guia PAGO", async () => {
    const guia = await emitGuia();
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: `/v1/das/guias/${guia.id}/pagamentos`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        valor_pago: guia.valor_total,
        data_pagamento: "2026-06-20",
        meio: "pix",
      },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json().guia.status).toBe("PAGO");
    expect(res.json().pagamento.meio).toBe("pix");
  });

  it("POST pagamento duplicado em guia PAGO retorna 409", async () => {
    const guia = await emitGuia();
    const app = await buildApp();
    const payload = {
      valor_pago: guia.valor_total,
      data_pagamento: "2026-06-20",
      meio: "manual",
    };

    const first = await app.inject({
      method: "POST",
      url: `/v1/das/guias/${guia.id}/pagamentos`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload,
    });
    expect(first.statusCode).toBe(201);

    const second = await app.inject({
      method: "POST",
      url: `/v1/das/guias/${guia.id}/pagamentos`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload,
    });
    expect(second.statusCode).toBe(409);
    expect(second.json().error).toBe("GUIA_STATUS_TRANSITION_DENIED");
  });

  it("GET /v1/das/guias/:id/pagamentos lista historico", async () => {
    const guia = await emitGuia();
    const app = await buildApp();
    await app.inject({
      method: "POST",
      url: `/v1/das/guias/${guia.id}/pagamentos`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        valor_pago: guia.valor_total,
        data_pagamento: "2026-06-21",
        meio: "boleto",
      },
    });

    const list = await app.inject({
      method: "GET",
      url: `/v1/das/guias/${guia.id}/pagamentos`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(list.statusCode).toBe(200);
    expect(list.json().pagamentos.length).toBe(1);
  });
});
