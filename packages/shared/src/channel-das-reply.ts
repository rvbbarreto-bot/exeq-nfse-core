import type { GuiaFiscalResponse } from "./das.js";

function formatBrl(value: number): string {
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatCompetenciaLabel(competencia: string): string {
  const [y, m] = competencia.split("-");
  if (!y || !m) return competencia;
  const d = new Date(Number(y), Number(m) - 1, 1);
  return d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

export function buildChannelDasGuiaReply(
  guia: Pick<
    GuiaFiscalResponse,
    "tipo_guia" | "competencia" | "valor_total" | "data_vencimento" | "linha_digitavel" | "pix_copia_cola" | "status"
  >,
  opts?: { duplicate?: boolean; missingDarfFields?: boolean },
): string {
  if (opts?.missingDarfFields) {
    return (
      "Para emitir DARF pelo WhatsApp, informe o codigo da receita.\n" +
      "Exemplo: *DARF codigo 0561 competencia 05/2026*\n" +
      "Ou acesse o portal EXEQ em Fiscal > Guias DAS/DARF."
    );
  }

  const tipo = guia.tipo_guia === "DARF" ? "DARF" : "DAS";
  const header = opts?.duplicate
    ? `Ja existe guia ${tipo} de ${formatCompetenciaLabel(guia.competencia)}:`
    : `Guia ${tipo} de ${formatCompetenciaLabel(guia.competencia)} gerada:`;

  const lines = [
    header,
    `Valor: ${formatBrl(guia.valor_total)}`,
    guia.data_vencimento ? `Vencimento: ${guia.data_vencimento.split("-").reverse().join("/")}` : null,
    guia.linha_digitavel ? `Linha digitavel:\n${guia.linha_digitavel}` : null,
    guia.pix_copia_cola ? `PIX copia e cola:\n${guia.pix_copia_cola}` : null,
    guia.status === "PAGO" ? "Status: PAGO" : null,
    "PDF disponivel no portal EXEQ (Fiscal > Guias DAS/DARF).",
  ].filter(Boolean);

  return lines.join("\n\n");
}

export function buildChannelDasEmitErrorReply(code: string): string {
  if (code === "RECEITA_GATEWAY_UNAVAILABLE") {
    return "Nao foi possivel consultar a Receita agora. Tente novamente em alguns minutos ou use o portal EXEQ.";
  }
  if (code === "RECEITA_DAS_CAPTURE_URL_NOT_CONFIGURED") {
    return "Emissao DAS indisponivel no momento (gateway Receita nao configurado). Contate o suporte EXEQ.";
  }
  if (code === "PROVIDER_NOT_FOUND") {
    return "Prestador nao cadastrado. Configure o CNPJ no portal antes de emitir DAS.";
  }
  return "Nao foi possivel gerar a guia DAS. Tente pelo portal EXEQ ou contate o suporte.";
}
