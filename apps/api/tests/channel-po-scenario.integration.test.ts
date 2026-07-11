import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.js";
import { closeDb, withTenant } from "../src/db/client.js";
import { runMigrations } from "../src/db/migrate.js";
import { processChannelInbound } from "../src/modules/channel/process-channel-inbound.use-case.js";
import {
  buildGreetingReply,
  extractFiscalServiceCode,
  normalizeChannelInboundText,
  parseConsolidatedChannelMessages,
} from "@exeq/shared";
import { randomUUID } from "node:crypto";

describe("Cenário PO — Emissão NFS-e completa via WhatsApp", () => {
  let tenantId: string;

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

  it("Fluxo feliz: bloco completo → service_id e amount corretos", async () => {
    const phone = `+55117${String(Date.now()).slice(-8)}`;
    await withTenant(tenantId, async (db) => {
      await processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phone,
          message_id: `po-setup-${Date.now()}`,
          text: "quero emitir nota",
          contact_name: "Ricardo",
        },
        randomUUID(),
      );

      const dataBlock = [
        "Maria Carolina de Oliveira Vitoriano",
        "529.982.247-25",
        "Rua josé florido",
        "108",
        "Jardim Alvinopolis",
        "12943480",
        "Atibaia",
        "01.07.01",
        "199,00",
        "22/06/2026",
        "Manutenção de computador",
      ].join("\n");

      const result = await processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phone,
          message_id: `po-data-${Date.now()}`,
          text: dataBlock,
          contact_name: "Ricardo",
        },
        randomUUID(),
      );

      expect(result.reply_text?.trim().length).toBeGreaterThan(10);

      const { getChannelSession, findActiveChannelSessionByPhone } = await import(
        "../src/modules/channel/channel.service.js"
      );
      const session = await findActiveChannelSessionByPhone(db, tenantId, phone);
      const full = await getChannelSession(db, tenantId, session!.id);
      const draft = full.draft_payload;

      expect(draft.amount_cents).toBe(19_900);
      expect(draft.service_code).toBe("01.07.01");
      expect(draft.tomador_document).toBe("52998224725");
      expect(draft.service_id).toBeTruthy();
      expect(draft.competence_date).toBe("2026-06-22");
    });
  });

  it("CPF inválido → reply orientativo, sem erro genérico", async () => {
    const phone = `+55116${String(Date.now()).slice(-8)}`;
    const result = await withTenant(tenantId, (db) =>
      processChannelInbound(
        db,
        tenantId,
        {
          phone_e164: phone,
          message_id: `po-invalid-${Date.now()}`,
          text: "Maria Carolina\n263.911.188-88\n199,00",
          contact_name: "Ricardo",
        },
        randomUUID(),
      ),
    );
    expect(result.reply_text).toContain("CPF ou CNPJ");
    expect(result.reply_text).not.toContain("houve um erro ao processar");
  });

  it('Código 01.07.01 → service_code, não amount_cents', () => {
    expect(extractFiscalServiceCode("01.07.01")).toBe("01.07.01");
    const r = parseConsolidatedChannelMessages("01.07.01", {
      currentDraft: { amount_cents: 19_900 },
    });
    expect(r.mergedPatch.service_code).toBe("01.07.01");
    expect(r.mergedPatch.amount_cents).toBeUndefined();
  });

  it('Typo "quro emetir nota" → saudação com endereço', () => {
    expect(normalizeChannelInboundText("quro emetir nota")).toContain("quero emitir");
    const reply = buildGreetingReply("Ricardo", false);
    expect(reply).toContain("endereço");
  });
});
