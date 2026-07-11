import { describe, expect, it } from "vitest";
import {
  CHANNEL_FLUSH_EMPTY_REPLY_MESSAGE,
  CHANNEL_FLUSH_SYSTEM_ERROR_MESSAGE,
} from "@exeq/shared";
import { buildChannelFlushReply } from "../src/modules/channel/channel-flush-reply.js";

describe("channel-debounce-flush.handler — buildChannelFlushReply", () => {
  it("INVALID_DOCUMENT → mensagem orientativa", () => {
    const reply = buildChannelFlushReply(null, new Error("INVALID_DOCUMENT"));
    expect(reply.text).toContain("CPF ou CNPJ inválido");
    expect(reply.text).not.toContain("erro ao processar");
    expect(reply.skipEvolution).toBe(false);
  });

  it("erro de sistema → instabilidade", () => {
    const reply = buildChannelFlushReply(null, new Error("connection timeout"));
    expect(reply.text).toBe(CHANNEL_FLUSH_SYSTEM_ERROR_MESSAGE);
  });

  it("reply vazio → fallback (silêncio nunca)", () => {
    const reply = buildChannelFlushReply(
      { session_id: "s", status: "collecting", reply_text: "", emitted: false },
      null,
    );
    expect(reply.text).toBe(CHANNEL_FLUSH_EMPTY_REPLY_MESSAGE);
    expect(reply.text.trim().length).toBeGreaterThan(0);
  });

  it("fluxo feliz preserva reply_text", () => {
    const reply = buildChannelFlushReply(
      {
        session_id: "s",
        status: "ready_to_confirm",
        reply_text: "Resumo da nota…",
        emitted: false,
      },
      null,
    );
    expect(reply.text).toBe("Resumo da nota…");
  });

  it("skip_evolution_reply quando fase 2 já entregue", () => {
    const reply = buildChannelFlushReply(
      {
        session_id: "s",
        status: "authorized",
        reply_text: "Sua NFS-e foi autorizada!",
        emitted: true,
        skip_evolution_reply: true,
      },
      null,
    );
    expect(reply.skipEvolution).toBe(true);
    expect(reply.text).toBe("");
  });
});
