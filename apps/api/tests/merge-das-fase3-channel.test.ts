process.env.FOCUS_MOCK = "true";
process.env.RECEITA_DAS_MOCK = "true";
process.env.FISCAL_DAS_ENABLED = "true";
process.env.FISCAL_DAS_CHANNEL_ENABLED = "true";

import { config } from "dotenv";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { runSeed } from "../src/db/seed.js";
import { processChannelInbound } from "../src/modules/channel/process-channel-inbound.use-case.js";
import { randomUUID } from "node:crypto";
import { restoreSeedPublishedCatalog } from "./helpers/restore-seed-catalog.js";

config({ path: path.resolve(process.cwd(), "../../.env") });

function uniqueCompetencia(): string {
  const tick = Date.now();
  const year = 2020 + (tick % 50);
  const month = String((Math.floor(tick / 1000) % 12) + 1).padStart(2, "0");
  return `${year}-${month}`;
}

describe("Merge DAS Fase 3 — WhatsApp DAS", () => {
  let tenantId: string;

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
    tenantId = login.json().tenant_id;
    await app.close();
  }, 60_000);

  afterAll(async () => {
    await closeDb();
  });

  it("mensagem 'emitir DAS' retorna guia com linha digitavel", async () => {
    const phone = `+55117${String(Date.now()).slice(-8)}`;
    const competencia = uniqueCompetencia();
    const result = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phone,
          message_id: `das-wa-${Date.now()}`,
          text: `Quero emitir o DAS competencia ${competencia}`,
          contact_name: "Ricardo",
        },
        randomUUID(),
      ),
    );

    expect(result.emitted).toBe(true);
    expect(result.reply_text).toContain("Linha digitavel");
    expect(result.reply_text).toContain("Valor:");
  });

  it("segunda mensagem mesma competencia informa guia existente", async () => {
    const phone = `+55116${String(Date.now()).slice(-8)}`;
    const competencia = uniqueCompetencia();
    const text = `Gerar guia DAS competencia ${competencia}`;
    const first = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        { phone_e164: phone, message_id: `das-dup-1-${Date.now()}`, text },
        randomUUID(),
      ),
    );
    expect(first.emitted).toBe(true);

    const second = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        { phone_e164: phone, message_id: `das-dup-2-${Date.now()}`, text },
        randomUUID(),
      ),
    );
    expect(second.emitted).toBe(false);
    expect(second.reply_text).toContain("Ja existe guia");
  });

  it("DARF sem codigo orienta usuario", async () => {
    const phone = `+55115${String(Date.now()).slice(-8)}`;
    const result = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phone,
          message_id: `darf-wa-${Date.now()}`,
          text: "Emitir DARF maio 2026",
        },
        randomUUID(),
      ),
    );
    expect(result.emitted).toBe(false);
    expect(result.reply_text).toContain("codigo da receita");
  });
});
