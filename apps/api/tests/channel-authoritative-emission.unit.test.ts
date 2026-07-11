import { describe, expect, it } from "vitest";
import { draftToEmitRequest, isWhatsAppTomadorComplete } from "@exeq/shared";

const completeDraft = {
  provider_id: "550e8400-e29b-41d4-a716-446655440001",
  customer_id: "550e8400-e29b-41d4-a716-446655440002",
  service_id: "550e8400-e29b-41d4-a716-446655440003",
  ibge_code: "3504107",
  competence_date: "2026-06-22",
  amount_cents: 11_143,
  description: "Manutenção informada no WhatsApp",
  tomador_name: "Maria Carolina",
  tomador_document: "26391118841",
  service_code: "1.01",
  tomador_address: {
    street: "Rua Jose Florido",
    number: "108",
    district: "Jardim Alvinopolis",
    zip_code: "12943480",
    ibge_code: "3504107",
  },
};

describe("channel authoritative emission", () => {
  it("draftToEmitRequest exige tomador completo do WhatsApp", () => {
    expect(isWhatsAppTomadorComplete(completeDraft)).toBe(true);
    const emit = draftToEmitRequest(completeDraft, "idem-wa-1");
    expect(emit.amount_cents).toBe(11_143);
    expect(emit.description).toBe("Manutenção informada no WhatsApp");
    expect(emit.tomador?.name).toBe("Maria Carolina");
    expect(emit.tomador?.document).toBe("26391118841");
    expect(emit.tomador?.address.zip_code).toBe("12943480");
  });

  it("rejeita emissão sem tomador WhatsApp completo", () => {
    expect(() =>
      draftToEmitRequest(
        { ...completeDraft, tomador_address: { street: "Rua A" } },
        "idem-wa-2",
      ),
    ).toThrow(/CHANNEL_EMIT_TOMADOR_INCOMPLETE/);
  });
});
