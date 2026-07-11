process.env.FOCUS_MOCK = "true";
process.env.NF_SYNC_PROCESSING = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";
import { setupEmissionMasterData } from "./helpers/emission-setup.js";
import { channelHeaders } from "./helpers/channel-setup.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

describe("Canal — PATCH draft enriquece master data (cutover n8n)", () => {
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
    const token = login.json().access_token;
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

  it("PATCH com FKs resolve tomador e fica ready_to_confirm", async () => {
    const app = await buildApp();
    const create = await app.inject({
      method: "POST",
      url: "/v1/channel/sessions",
      headers: channelHeaders(),
      payload: { phone_e164: "+5511999001122", idempotency_key: `cutover-patch-${Date.now()}` },
    });
    expect(create.statusCode).toBe(201);
    const sessionId = create.json().session_id as string;

    const patch = await app.inject({
      method: "PATCH",
      url: `/v1/channel/sessions/${sessionId}`,
      headers: channelHeaders(),
      payload: {
        provider_id: providerId,
        customer_id: customerId,
        service_id: serviceId,
        ibge_code: "3504107",
        competence_date: "2026-06-01",
        amount_cents: 150_000,
        description: "Homolog cutover PATCH",
      },
    });

    expect(patch.statusCode).toBe(200);
    const body = patch.json();
    expect(body.status).toBe("ready_to_confirm");
    expect(body.missing_fields).toEqual([]);
    expect(body.draft.tomador_name).toBeTruthy();
    expect(body.draft.service_code).toBeTruthy();
    await app.close();
  });
});
