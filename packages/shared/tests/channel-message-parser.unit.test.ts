import { describe, expect, it } from "vitest";
import {
  buildChannelCollectReply,
  parseChannelMessageText,
} from "../src/channel-message-parser.js";

describe("channel-message-parser", () => {
  it("detecta confirmação", () => {
    expect(parseChannelMessageText("confirmar").intent).toBe("confirm");
    expect(parseChannelMessageText("  pode emitir  ").intent).toBe("confirm");
    expect(parseChannelMessageText("CONFIRMADO").intent).toBe("confirm");
    expect(parseChannelMessageText("confirmada").intent).toBe("confirm");
    expect(parseChannelMessageText("confirmo a emissão").intent).toBe("confirm");
    expect(parseChannelMessageText("sim, confirmo").intent).toBe("confirm");
    expect(parseChannelMessageText("pode confirmar").intent).toBe("confirm");
    expect(parseChannelMessageText("confirmo a emissão", {
      currentDraft: {
        tomador_name: "Maria",
        tomador_document: "26391118841",
        amount_cents: 12_343,
        description: "Manutenção",
        competence_date: "2026-06-22",
        service_code: "1.01",
        ibge_code: "3504107",
      },
    }).patch).toEqual({});
  });

  it("extrai valor BR", () => {
    const r = parseChannelMessageText("R$ 1,02 serviço: teste");
    expect(r.intent).toBe("inform");
    expect(r.patch.amount_cents).toBe(102);
    expect(r.patch.description).toBe("teste");
  });

  it("extrai Atibaia", () => {
    const r = parseChannelMessageText("emitir para Atibaia R$ 1,00");
    expect(r.patch.ibge_code).toBe("3504107");
    expect(r.patch.amount_cents).toBe(100);
  });

  it("extrai campos rotulados em várias linhas", () => {
    const text = [
      "Documento: 52998224725",
      "Valor: R$ 1.200,00",
      "Descrição: Consultoria",
      "Data: 01/06/2026",
      "Código do serviço: 1.01",
      "Código do município da prestação: 3504107",
    ].join("\n");
    const r = parseChannelMessageText(text);
    expect(r.intent).toBe("inform");
    expect(r.patch.tomador_document).toBe("52998224725");
    expect(r.patch.amount_cents).toBe(120000);
    expect(r.patch.service_code).toBe("1.01");
    expect(r.patch.ibge_code).toBe("3504107");
  });

  it("não monta resumo de confirmação sem tomador V11A", () => {
    const msg = buildChannelCollectReply([], {
      amount_cents: 100,
      description: "Consultoria",
      ibge_code: "3504107",
      provider_id: "p1",
      service_id: "s1",
      competence_date: "2026-06-22",
    });
    expect(msg).not.toContain("Resumo da NFS-e");
    expect(msg).not.toContain("confirmar para emitir");
    expect(msg.toLowerCase()).toMatch(/cliente|documento|valor/);
  });

  it("nunca retorna lista vazia após informe (IDs internos pendentes)", () => {
    const msg = buildChannelCollectReply([], {
      tomador_name: "Maria Silva",
      tomador_document: "52998224725",
      amount_cents: 120_000,
      description: "Consultoria",
      competence_date: "2026-06-22",
      service_code: "1.01",
      ibge_code: "3504107",
      provider_id: "p1",
      tomador_address: {
        street: "Rua A",
        number: "10",
        district: "Centro",
        zip_code: "12940000",
        city_name: "Atibaia",
      },
    });
    expect(msg).not.toMatch(/informe:\s*\./);
    expect(msg).not.toMatch(/informe:\s*$/m);
    expect(msg.length).toBeGreaterThan(20);
  });

  it("detecta pergunta sobre dados obrigatórios como unknown (resposta = campos faltantes)", () => {
    expect(parseChannelMessageText("Quais os dados que preciso enviar?").intent).toBe("unknown");
    expect(parseChannelMessageText("Me fala pf.").intent).toBe("unknown");
  });

  it("extrai valor coloquial mil reais", () => {
    expect(parseChannelMessageText("mil reais").patch.amount_cents).toBe(100_000);
    expect(parseChannelMessageText("valor de mil reais").patch.amount_cents).toBe(100_000);
    expect(parseChannelMessageText("valor mil reais").patch.amount_cents).toBe(100_000);
  });

  it('não trata "mil reais" como descrição após intenção de emissão', () => {
    const r = parseChannelMessageText("mil reais", {
      currentDraft: { tomador_name: "João" },
    });
    expect(r.patch.amount_cents).toBe(100_000);
    expect(r.patch.description).toBeUndefined();
  });

  it('não trata "emitir uma nots" como descrição fiscal', () => {
    const r = parseChannelMessageText("Emitir uma nots");
    expect(r.patch.description).toBeUndefined();
  });

  it("extrai CNPJ formatado e valor em mensagem livre", () => {
    const r = parseChannelMessageText("56.004.031/0001-75, valor 1.234,00 cidade atibaia.");
    expect(r.intent).toBe("inform");
    expect(r.patch.tomador_document).toBe("56004031000175");
    expect(r.patch.amount_cents).toBe(123400);
    expect(r.patch.ibge_code).toBe("3504107");
  });

  it('extrai serviço com prefixo "serviço …" sem dois-pontos', () => {
    const r = parseChannelMessageText("serviço desenvolvimento de software");
    expect(r.intent).toBe("inform");
    expect(r.patch.service_hint).toBe("desenvolvimento de software");
    expect(r.patch.description).toBe("desenvolvimento de software");
  });

  it('extrai "o serviço é serviço …" em linguagem natural', () => {
    const r = parseChannelMessageText("o serviço é serviço desenvolvimento de software");
    expect(r.intent).toBe("inform");
    expect(r.patch.service_hint).toBe("desenvolvimento de software");
  });

  it("extrai código 1.07 com descrição longa do serviço", () => {
    const text =
      "1.07 Suporte técnico em informática, inclusive instalação, configuração e manutenção de programas";
    const r = parseChannelMessageText(text);
    expect(r.patch.service_code).toBe("1.07");
    expect(r.patch.service_hint).toMatch(/Suporte técnico/i);
  });

  it("cidade Barueri vai para tomador quando falta cidade do tomador", () => {
    const r = parseChannelMessageText("Barueri", {
      currentDraft: {
        tomador_name: "Empresa Teste Ltda",
        tomador_document: "11444777000161",
        amount_cents: 100_000,
        description: "Consultoria",
        competence_date: "2026-06-22",
        service_code: "1.01",
        ibge_code: "3504107",
        tomador_address: {
          street: "Rua A",
          number: "10",
          district: "Centro",
          zip_code: "06401000",
        },
      },
    });
    expect(r.patch.tomador_address?.ibge_code).toBe("3505708");
    expect(r.patch.ibge_code).toBeUndefined();
  });
});
