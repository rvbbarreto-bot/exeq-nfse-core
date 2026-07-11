import { normalizeChannelInboundText } from "./channel-conversation.js";

const MONTH_NAMES: Record<string, number> = {
  janeiro: 1,
  jan: 1,
  fevereiro: 2,
  fev: 2,
  marco: 3,
  março: 3,
  mar: 3,
  abril: 4,
  abr: 4,
  maio: 5,
  mai: 5,
  junho: 6,
  jun: 6,
  julho: 7,
  jul: 7,
  agosto: 8,
  ago: 8,
  setembro: 9,
  set: 9,
  outubro: 10,
  out: 10,
  novembro: 11,
  nov: 11,
  dezembro: 12,
  dez: 12,
};

export function defaultDasCompetenciaMonth(): string {
  const now = new Date();
  const prev = now.getMonth() === 0 ? new Date(now.getFullYear() - 1, 11, 1) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
  return `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
}

/** Detecta pedido de guia DAS/DARF no WhatsApp (sem confundir com NFS-e). */
export function isDasChannelRequest(text: string): boolean {
  const t = normalizeChannelInboundText(text);
  if (!t) return false;
  if (/\b(nfse|nfs-?e|nota fiscal)\b/i.test(t) && !/\b(das|darf|guia)\b/i.test(t)) return false;
  if (/\b(das|darf)\b/i.test(t)) return true;
  if (/\bguia\b.*\b(simples|arrecadacao|arrecadação)\b/i.test(t)) return true;
  if (/\b(emitir|gerar|quero|preciso|manda)\b.*\bguia\b/i.test(t)) return true;
  return false;
}

export function parseDasCompetenciaFromText(text: string): string | null {
  const t = normalizeChannelInboundText(text);

  const iso = t.match(/\b(20\d{2})[-/](0[1-9]|1[0-2])\b/);
  if (iso) return `${iso[1]}-${iso[2]}`;

  const br = t.match(/\b(0[1-9]|1[0-2])[/\-](20\d{2})\b/);
  if (br) return `${br[2]}-${br[1]}`;

  for (const [name, month] of Object.entries(MONTH_NAMES)) {
    const re = new RegExp(`\\b${name}\\b(?:\\s+de)?\\s+(20\\d{2})`, "i");
    const m = t.match(re);
    if (m) return `${m[1]}-${String(month).padStart(2, "0")}`;
  }

  return null;
}

export function parseDasChannelTipoGuia(text: string): "DAS" | "DARF" {
  return /\bdarf\b/i.test(normalizeChannelInboundText(text)) ? "DARF" : "DAS";
}

export function parseDarfCodigoReceitaFromText(text: string): string | null {
  const t = normalizeChannelInboundText(text);
  const labeled = t.match(/\bc[oó]digo(?:\s+receita)?\s+(\d{3,4})\b/i);
  return labeled?.[1] ?? null;
}

export type ParsedDasChannelRequest = {
  tipo_guia: "DAS" | "DARF";
  competencia: string;
  codigo_receita?: string;
  periodo_apuracao?: string;
};

export function parseDasChannelRequest(text: string): ParsedDasChannelRequest | null {
  if (!isDasChannelRequest(text)) return null;
  const tipo_guia = parseDasChannelTipoGuia(text);
  const competencia = parseDasCompetenciaFromText(text) ?? defaultDasCompetenciaMonth();
  const result: ParsedDasChannelRequest = { tipo_guia, competencia };
  if (tipo_guia === "DARF") {
    const codigo = parseDarfCodigoReceitaFromText(text);
    if (codigo) {
      result.codigo_receita = codigo;
      const [y, m] = competencia.split("-");
      const lastDay = new Date(Number(y), Number(m), 0).getDate();
      result.periodo_apuracao = `${y}-${m}-${String(lastDay).padStart(2, "0")}`;
    }
  }
  return result;
}
