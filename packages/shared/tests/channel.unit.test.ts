import { describe, expect, it } from "vitest";
import {
  buildChannelStatusMessage,
  buildChannelEmissionReply,
  draftToEmitRequest,
  getMissingDraftFields,
  isChannelDraftReadyForConfirm,
  isDraftReady,
} from "../src/channel.js";

describe("channel draft", () => {
  const complete = {
    provider_id: "550e8400-e29b-41d4-a716-446655440001",
    customer_id: "550e8400-e29b-41d4-a716-446655440002",
    service_id: "550e8400-e29b-41d4-a716-446655440003",
    ibge_code: "3504107",
    competence_date: "2026-06-01",
    amount_cents: 100000,
  };

  it("detecta campos faltantes", () => {
    expect(getMissingDraftFields({ ibge_code: "3504107" }).length).toBeGreaterThan(0);
    expect(isDraftReady(complete)).toBe(true);
  });

  it("nao libera confirmacao sem V11A mesmo com customer_id", () => {
    expect(
      isChannelDraftReadyForConfirm({
        ...complete,
        tomador_name: undefined,
        tomador_document: undefined,
      }),
    ).toBe(false);
  });

  it("libera confirmacao com IDs, V11A e tomador documento+nome (sem endereco)", () => {
    expect(
      isChannelDraftReadyForConfirm({
        ...complete,
        tomador_name: "Empresa Exemplo Ltda",
        tomador_document: "11444777000161",
        description: "Consultoria",
        service_code: "1.01",
      }),
    ).toBe(true);
  });

  it("libera confirmacao com endereco tomador opcional", () => {
    expect(
      isChannelDraftReadyForConfirm({
        ...complete,
        tomador_name: "Empresa Exemplo Ltda",
        tomador_document: "11444777000161",
        description: "Consultoria",
        service_code: "1.01",
        tomador_address: {
          street: "Rua Exemplo",
          number: "100",
          district: "Centro",
          zip_code: "12940000",
          ibge_code: "3525102",
        },
      }),
    ).toBe(true);
  });

  it("converte draft para emit request com tomador minimo (sem endereco)", () => {
    const emit = draftToEmitRequest(
      {
        ...complete,
        tomador_name: "Tomador Sem Municipio",
        tomador_document: "11444777000161",
        description: "Consultoria via WhatsApp",
      },
      "channel-idem-002",
    );
    expect(emit.tomador?.name).toBe("Tomador Sem Municipio");
    expect(emit.tomador?.address).toBeUndefined();
  });

  it("converte draft completo para emit request com tomador WhatsApp", () => {
    const emit = draftToEmitRequest(
      {
        ...complete,
        tomador_name: "Empresa Exemplo Ltda",
        tomador_document: "11444777000161",
        description: "Consultoria via WhatsApp",
        tomador_address: {
          street: "Rua Exemplo",
          number: "100",
          district: "Centro",
          zip_code: "12943480",
          ibge_code: "3504107",
        },
      },
      "channel-idem-001",
    );
    expect(emit.idempotency_key).toBe("channel-idem-001");
    expect(emit.amount_cents).toBe(100000);
    expect(emit.description).toBe("Consultoria via WhatsApp");
    expect(emit.tomador?.name).toBe("Empresa Exemplo Ltda");
    expect(emit.tomador?.address.zip_code).toBe("12943480");
  });

  it("monta mensagem de notificacao autorizada (Focus)", () => {
    const msg = buildChannelStatusMessage("nf.authorized", {
      issue_id: "550e8400-e29b-41d4-a716-446655440099",
      focus_ref: "ref-123",
      nfse_provider_kind: "focus_nacional",
      numero_nfse: "29",
      chave_acesso: "35041072237229907000137000000000002926065143186666",
      has_pdf: true,
      has_xml: true,
    });
    expect(msg).toContain("autorizada");
    expect(msg).toContain("Número: 29");
    expect(msg).toContain("Chave de acesso:");
    expect(msg).toContain("Ref Focus");
    expect(msg).toContain("PDF");
    expect(msg).toContain("XML");
  });

  it("monta mensagem de notificacao autorizada (Betha)", () => {
    const msg = buildChannelStatusMessage("nf.authorized", {
      issue_id: "550e8400-e29b-41d4-a716-446655440099",
      focus_ref: "betha-mock-ref",
      nfse_provider_kind: "betha",
    });
    expect(msg).toContain("Ref Betha");
    expect(msg).toContain("betha-mock-ref");
  });

  it("resposta imediata apos confirmacao reflete status terminal", () => {
    const authorized = buildChannelEmissionReply({
      issue_id: "550e8400-e29b-41d4-a716-446655440099",
      status: "authorized",
      focus_ref: "exeq-ref",
      nfse_provider_kind: "focus_nacional",
    });
    expect(authorized.terminal).toBe(true);
    expect(authorized.reply_text).toContain("autorizada");

    const rejected = buildChannelEmissionReply({
      issue_id: "550e8400-e29b-41d4-a716-446655440099",
      status: "rejected",
    });
    expect(rejected.reply_text).toContain("Nao foi possivel");

    const queued = buildChannelEmissionReply({
      issue_id: "550e8400-e29b-41d4-a716-446655440099",
      status: "queued",
    });
    expect(queued.terminal).toBe(false);
    expect(queued.reply_text).toContain("ainda não foi enviada");
  });
});
