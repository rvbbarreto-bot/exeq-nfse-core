process.env.FOCUS_MOCK = "false";
process.env.FACTORY_NF_AMOUNT_CAP_CENTS = "400";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("PO — teto R$ 4,00 só em POST /v1/nf/issues (fábrica; WhatsApp livre)", () => {
  let token: string;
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
    const md = await setupEmissionMasterData(app, token);
    providerId = md.providerId;
    customerId = md.customerId;
    serviceId = md.serviceId;
    await app.close();
  }, 60_000);

  afterAll(async () => {
    await restoreSeedPublishedCatalog();
    await closeDb();
  });

  it("rejeita POST /v1/nf/issues acima do teto", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/nf/issues",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        idempotency_key: `cap-exceeded-${Date.now()}`,
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2026-06-01",
        amount_cents: 401,
        description: "Homolog cap PO",
      },
    });

    expect(res.statusCode).toBe(422);
    expect(res.json().error).toBe("FACTORY_NF_AMOUNT_CAP_EXCEEDED");
    expect(res.json().max_cents).toBe(400);
    await app.close();
  });

  it("aceita emissão até R$ 4,00 (sem submit Focus — falha credencial/token ok)", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/v1/nf/issues",
      headers: { authorization: `Bearer ${token}` },
      payload: {
        idempotency_key: `cap-ok-${Date.now()}`,
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2026-06-01",
        amount_cents: 400,
        description: "Homolog cap PO ok",
      },
    });

    expect(res.statusCode).not.toBe(422);
    expect(res.json().error).not.toBe("FACTORY_NF_AMOUNT_CAP_EXCEEDED");
    await app.close();
  });
});
