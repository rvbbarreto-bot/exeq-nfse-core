import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { processChannelInbound } from "../src/modules/channel/process-channel-inbound.use-case.js";
import { randomUUID } from "node:crypto";

describe("Canal WhatsApp — bloco PO Ricardo 20:17", () => {
  let tenantId: string;
  const phone = "+5511973857162";

  beforeAll(async () => {
    await runMigrations();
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

  it("saudação + intenção lista campos faltantes", async () => {
    const phoneGreet = `+55119${String(Date.now()).slice(-8)}`;
    const text = ["opa", "buenas", "quero emitir uma nota"].join("\n");
    const result = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phoneGreet,
          message_id: `qa-ricardo-greet-${Date.now()}`,
          text,
          contact_name: "Ricardo",
        },
        randomUUID(),
      ),
    );

    expect(result.emitted).toBe(false);
    expect(result.reply_text).toContain("nome do cliente");
    expect(result.reply_text).toContain("logradouro do tomador");
  });

  it("bloco de dados retorna resposta (não silêncio) e avança coleta", async () => {
    const phoneBlock = `+55118${String(Date.now()).slice(-8)}`;
    await withTenant(tenantId, async (db) => {
      await processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phoneBlock,
          message_id: `qa-ricardo-setup-${Date.now()}`,
          text: "quero emitir uma nota",
          contact_name: "Ricardo",
        },
        randomUUID(),
      );

      const dataBlock = [
        "Maria Carolina de Oliveira Vitoriano",
        "52998224725",
        "199,00",
        "Manutenção de computador",
        "22/06/2026",
        "01.07.01",
        "Atibaia",
        "Rua josé florido",
        "108",
        "Jardim Alvinopolis",
        "12943480",
        "Atibaia",
      ].join("\n");

      const result = await processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phoneBlock,
          message_id: `qa-ricardo-data-${Date.now()}`,
          text: dataBlock,
          contact_name: "Ricardo",
        },
        randomUUID(),
      );

      expect(result.reply_text?.trim().length).toBeGreaterThan(10);
      expect(result.reply_text).not.toBe("");

      const { getChannelSession, findActiveChannelSessionByPhone } = await import(
        "../src/modules/channel/channel.service.js"
      );
      const session = await findActiveChannelSessionByPhone(db, tenantId, phoneBlock);
      expect(session).not.toBeNull();
      const full = await getChannelSession(db, tenantId, session!.id);
      const draft = full.draft_payload;

      expect(draft.tomador_name).toBe("Maria Carolina de Oliveira Vitoriano");
      expect(draft.tomador_document).toBe("52998224725");
      expect(draft.amount_cents).toBe(19_900);
      expect(draft.description).toBe("Manutenção de computador");
      expect(draft.competence_date).toBe("2026-06-22");
      expect(draft.service_code).toBe("01.07.01");
      expect(draft.tomador_address?.street).toBe("Rua josé florido");
      expect(draft.tomador_address?.number).toBe("108");
      expect(draft.tomador_address?.district).toBe("Jardim Alvinopolis");
      expect(draft.tomador_address?.zip_code).toBe("12943480");
      expect(draft.service_id).toBeTruthy();
      expect(draft.amount_cents).toBe(19_900);
    });
  });

  it("CPF inválido retorna orientação sem erro genérico", async () => {
    const phone = `+55119${String(Date.now()).slice(-7)}1`;
    const dataBlock = [
      "Maria Carolina de Oliveira Vitoriano",
      "263.911.188-88",
      "199,00",
      "Manutenção de computador",
      "22/06/2026",
      "01.07.01",
      "Atibaia",
    ].join("\n");

    const result = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phone,
          message_id: `qa-invalid-cpf-${Date.now()}`,
          text: dataBlock,
          contact_name: "Ricardo",
        },
        randomUUID(),
      ),
    );

    expect(result.reply_text).toContain("CPF ou CNPJ");
    expect(result.reply_text).not.toContain("houve um erro ao processar");
  });

  it("typos quro/emetir reconhecem intenção de emissão", async () => {
    const r = await import("@exeq/shared").then((m) =>
      m.parseConsolidatedChannelMessages("oi\nquro emetir nota"),
    );
    expect(r.intents).toContain("emission_intent");
  });
});
