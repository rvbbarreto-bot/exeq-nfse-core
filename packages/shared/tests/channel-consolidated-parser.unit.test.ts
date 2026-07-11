import { describe, expect, it } from "vitest";
import { parseConsolidatedChannelMessages } from "../src/channel-consolidated-parser.js";

describe("M0.3 parseConsolidatedChannelMessages", () => {
  it("extrai saudação + intenção + data relativa em bloco multi-linha", () => {
    const text = [
      "oi",
      "boa noite",
      "quero emitir nova nota",
      "com data para ontem",
      "consegue emitir hoje?",
    ].join("\n");

    const r = parseConsolidatedChannelMessages(text, {
      currentDraft: { conversation_flags: { greeted: false } },
    });

    expect(r.lineCount).toBe(5);
    expect(r.mergedPatch.competence_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(r.socialOnly).toBe(false);
    expect(r.hasConfirm).toBe(false);
  });

  it("não trata bloco multi-linha só social como greeting único", () => {
    const text = ["oi", "boa noite", "quero emitir nova nota"].join("\n");
    const r = parseConsolidatedChannelMessages(text);

    expect(r.socialOnly).toBe(true);
    expect(r.trailingSocialIntent).toBe("emission_intent");
    expect(r.mergedPatch.amount_cents).toBeUndefined();
  });

  it("confirm em linha separada após dados", () => {
    const draft = {
      tomador_name: "João",
      tomador_document: "11444777000161",
      amount_cents: 100,
      description: "Consultoria",
      competence_date: "2026-06-01",
      service_code: "1.01",
      ibge_code: "3504107",
    };
    const r = parseConsolidatedChannelMessages("valor R$ 2,00\nCONFIRMAR", {
      currentDraft: draft,
    });

    expect(r.hasConfirm).toBe(true);
    expect(r.mergedPatch.amount_cents).toBe(200);
  });

  it("CONFIRMADO isolado dispara hasConfirm", () => {
    const r = parseConsolidatedChannelMessages("CONFIRMADO", {
      currentDraft: {
        tomador_name: "Maria",
        tomador_document: "26391118841",
        amount_cents: 12_343,
        service_code: "1.01",
        ibge_code: "3504107",
        status: "ready_to_confirm",
      } as never,
    });
    expect(r.hasConfirm).toBe(true);
    expect(r.mergedPatch).toEqual({});
  });

  it("confirmo a emissão dispara hasConfirm sem patch de descrição", () => {
    const draft = {
      tomador_name: "Maria",
      tomador_document: "26391118841",
      amount_cents: 12_343,
      description: "Manutenção",
      competence_date: "2026-06-22",
      service_code: "1.01",
      ibge_code: "3504107",
      customer_id: "c1",
      service_id: "s1",
      provider_id: "p1",
      tomador_address: {
        street: "Rua Teste",
        number: "108",
        district: "Centro",
        zip_code: "12943480",
        ibge_code: "3504107",
      },
    };
    const r = parseConsolidatedChannelMessages("confirmo a emissão", { currentDraft: draft });
    expect(r.hasConfirm).toBe(true);
    expect(r.mergedPatch.description).toBeUndefined();
    expect(r.mergedPatch).toEqual({});
  });

  it("sim confirmo e pode confirmar disparam hasConfirm", () => {
    const draft = { tomador_name: "Maria", amount_cents: 100 };
    expect(parseConsolidatedChannelMessages("sim confirmo", { currentDraft: draft }).hasConfirm).toBe(true);
    expect(parseConsolidatedChannelMessages("pode confirmar", { currentDraft: draft }).hasConfirm).toBe(true);
  });

  it("linha única mantém compatibilidade", () => {
    const r = parseConsolidatedChannelMessages("bom dia");
    expect(r.intents).toEqual(["greeting"]);
    expect(r.socialOnly).toBe(true);
  });

  it("consolida lote PO: valor, cidade e serviço natural", () => {
    const text = [
      "olá",
      "quero emitir mais uma nf",
      "quero uma nota no valor de 1.234,00",
      "cidade Atibaia",
      "serviço desenvolvimento de software",
    ].join("\n");

    const r = parseConsolidatedChannelMessages(text);
    expect(r.mergedPatch.amount_cents).toBe(123400);
    expect(r.mergedPatch.ibge_code).toBe("3504107");
    expect(r.mergedPatch.service_hint).toBe("desenvolvimento de software");
    expect(r.socialOnly).toBe(false);
  });

  it("consolida endereço do tomador linha a linha sem sobrescrever", () => {
    const text = [
      "Logradouro do tomador: Rua Homolog",
      "Numero do tomador: 100",
      "Bairro do tomador: Centro",
      "CEP do tomador: 12940000",
      "Codigo IBGE municipio tomador: 3504107",
    ].join("\n");

    const r = parseConsolidatedChannelMessages(text);
    expect(r.mergedPatch.tomador_address).toEqual({
      street: "Rua Homolog",
      number: "100",
      district: "Centro",
      zip_code: "12940000",
      ibge_code: "3504107",
    });
  });

  it("marca pergunta sobre dados obrigatórios sem extrair descrição", () => {
    const text = [
      "Olá, quero",
      "Emitir uma nots",
      "Para amanhã",
      "Quais os dados que preciso envias?",
      "Me fala pf.",
    ].join("\n");

    const r = parseConsolidatedChannelMessages(text);
    expect(r.hasHelp).toBe(false);
    expect(r.mergedPatch.description).toBeUndefined();
    expect(r.mergedPatch.competence_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("consolida valor coloquial mil reais com intenção de emissão", () => {
    const text = ["quero emitir nota", "mil reais"].join("\n");
    const r = parseConsolidatedChannelMessages(text);
    expect(r.mergedPatch.amount_cents).toBe(100_000);
    expect(r.mergedPatch.description).toBeUndefined();
  });

  it("consolida bloco PO Ricardo sem rótulos — rua e número na mesma linha", () => {
    const text = [
      "Maria Carolina de Oliveira Vitoriano",
      "263.911.188-88",
      "01.07.01",
      "Rua josé florido 108",
      "11999006600",
      "Jardim Alvinopolis",
      "12943480",
      "Atibaia",
    ].join("\n");

    const r = parseConsolidatedChannelMessages(text, {
      currentDraft: {
        amount_cents: 10_000,
        description: "Serviços prestados",
        competence_date: "2026-06-22",
        ibge_code: "3504107",
        conversation_flags: { greeted: true, missing_list_sent: true },
      },
    });

    expect(r.mergedPatch.tomador_name).toBe("Maria Carolina de Oliveira Vitoriano");
    expect(r.mergedPatch.tomador_document).toBe("26391118888");
    expect(r.mergedPatch.service_code).toBe("01.07.01");
    expect(r.mergedPatch.tomador_address).toMatchObject({
      street: "Rua josé florido",
      number: "108",
      district: "Jardim Alvinopolis",
      zip_code: "12943480",
      ibge_code: "3504107",
    });
    expect(r.mergedPatch.tomador_address?.number).not.toBe("11999006600");
  });

  it("consolida bloco PO Ricardo 20:17 — V11A completo + endereço linha a linha", () => {
    const text = [
      "Maria Carolina de Oliveira Vitoriano",
      "263.911.188-88",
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

    const r = parseConsolidatedChannelMessages(text, {
      currentDraft: {
        conversation_flags: { greeted: true, missing_list_sent: true },
      },
    });

    expect(r.mergedPatch.tomador_name).toBe("Maria Carolina de Oliveira Vitoriano");
    expect(r.mergedPatch.tomador_document).toBe("26391118888");
    expect(r.mergedPatch.amount_cents).toBe(19_900);
    expect(r.mergedPatch.description).toBe("Manutenção de computador");
    expect(r.mergedPatch.competence_date).toBe("2026-06-22");
    expect(r.mergedPatch.service_code).toBe("01.07.01");
    expect(r.mergedPatch.ibge_code).toBe("3504107");
    expect(r.mergedPatch.tomador_address).toMatchObject({
      street: "Rua josé florido",
      number: "108",
      district: "Jardim Alvinopolis",
      zip_code: "12943480",
      ibge_code: "3504107",
    });
    expect(r.mergedPatch.tomador_address?.zip_code).not.toBe("22062026");
    expect(r.mergedPatch.amount_cents).not.toBe(1_294_348_000);
  });

  it("não usa telefone como número do tomador", () => {
    const r = parseConsolidatedChannelMessages("11999006600", {
      currentDraft: {
        tomador_name: "Maria",
        tomador_document: "26391118888",
        amount_cents: 100,
        description: "Serviços",
        competence_date: "2026-06-22",
        service_code: "01.07.01",
        ibge_code: "3504107",
        tomador_address: {
          street: "Rua Teste",
          district: "Centro",
          zip_code: "12943480",
          ibge_code: "3504107",
        },
      },
    });
    expect(r.mergedPatch.tomador_address?.number).toBeUndefined();
  });
});
