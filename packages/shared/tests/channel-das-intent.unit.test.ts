import { describe, expect, it } from "vitest";
import {
  isDasChannelRequest,
  parseDasChannelRequest,
  parseDasCompetenciaFromText,
} from "../src/channel-das-intent.js";

describe("channel DAS intent", () => {
  it("detecta pedido DAS", () => {
    expect(isDasChannelRequest("Quero emitir o DAS de maio 2026")).toBe(true);
    expect(isDasChannelRequest("Quero emitir uma nota fiscal")).toBe(false);
  });

  it("nao confunde NFS-e com DAS", () => {
    expect(isDasChannelRequest("emitir nfse para cliente")).toBe(false);
    expect(isDasChannelRequest("emitir das e nfse")).toBe(true);
  });

  it("parse competencia MM/YYYY", () => {
    expect(parseDasCompetenciaFromText("DAS competencia 05/2026")).toBe("2026-05");
  });

  it("parse pedido DAS completo", () => {
    const req = parseDasChannelRequest("Gerar guia DAS maio 2026");
    expect(req?.tipo_guia).toBe("DAS");
    expect(req?.competencia).toBe("2026-05");
  });

  it("DARF exige codigo receita no parse", () => {
    const missing = parseDasChannelRequest("Emitir DARF maio 2026");
    expect(missing?.tipo_guia).toBe("DARF");
    expect(missing?.codigo_receita).toBeUndefined();

    const ok = parseDasChannelRequest("DARF codigo 0561 competencia 05/2026");
    expect(ok?.codigo_receita).toBe("0561");
  });
});
