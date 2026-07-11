import { env } from "../../config/env.js";

export type ReceitaCaptureResult = {
  valorPrincipal: number;
  valorMulta: number;
  valorJuros: number;
  dataVencimento: string;
  linhaDigitavel: string;
  pixCopiaCola: string;
  pdfBytes: Buffer;
  complianceStatus: "pendente" | "aprovado" | "bloqueado" | "dispensado";
};

export type CaptureDasInput = {
  cnpj: string;
  competencia: string;
};

export type CaptureDarfInput = CaptureDasInput & {
  codigoReceita: string;
  periodoApuracao: string;
};

export class ReceitaGatewayError extends Error {
  constructor(
    readonly code: string,
    message?: string,
    readonly httpStatus?: number,
  ) {
    super(message ?? code);
    this.name = "ReceitaGatewayError";
  }
}

export type ReceitaGatewayHealth = {
  provider: "mock" | "http";
  configured: boolean;
  capture_url: string | null;
  reachable: boolean;
  service?: string;
};

function vencimentoFromCompetencia(competencia: string): string {
  const [y, m] = competencia.split("-").map(Number);
  if (!y || !m) return "2030-12-20";
  const lastDay = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(Math.min(20, lastDay)).padStart(2, "0")}`;
}

function buildMockCapture(
  kind: "DAS" | "DARF",
  input: { cnpj: string; competencia: string },
): ReceitaCaptureResult {
  const cnpj = input.cnpj.replace(/\D/g, "");
  const baseValor = kind === "DARF" ? 320 : 150;
  const valor = baseValor + (Number(cnpj.slice(-2) || "0") % 50);
  const prefix = kind === "DARF" ? "856" : "858";
  return {
    valorPrincipal: valor,
    valorMulta: 0,
    valorJuros: 0,
    dataVencimento: vencimentoFromCompetencia(input.competencia),
    linhaDigitavel: `${prefix}00000000${String(Math.round(valor * 100)).padStart(10, "0")}12340201234567890123456789012345`,
    pixCopiaCola: `00020126580014br.gov.bcb.pix0136mock-${kind.toLowerCase()}`,
    pdfBytes: Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "utf8"),
    complianceStatus: "aprovado",
  };
}

function mapHttpError(status: number, bodyError?: string): ReceitaGatewayError {
  if (status === 502 || status === 503 || status === 504) {
    return new ReceitaGatewayError("RECEITA_GATEWAY_UNAVAILABLE", bodyError, status);
  }
  if (status === 422) {
    return new ReceitaGatewayError("RECEITA_VALIDATION_ERROR", bodyError ?? "validation_error", status);
  }
  return new ReceitaGatewayError(bodyError ?? `RECEITA_HTTP_${status}`, bodyError, status);
}

async function captureHttpOnce(
  path: "/das/capture" | "/darf/capture",
  body: Record<string, unknown>,
): Promise<ReceitaCaptureResult> {
  const base = env.RECEITA_DAS_CAPTURE_URL?.replace(/\/$/, "");
  if (!base) {
    throw new ReceitaGatewayError("RECEITA_DAS_CAPTURE_URL_NOT_CONFIGURED");
  }

  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.RECEITA_DAS_HTTP_TIMEOUT_MS),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("TimeoutError") || msg.includes("abort")) {
      throw new ReceitaGatewayError("RECEITA_GATEWAY_UNAVAILABLE", "timeout");
    }
    throw new ReceitaGatewayError("RECEITA_GATEWAY_UNAVAILABLE", msg);
  }

  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    valor_principal?: number;
    valor_multa?: number;
    valor_juros?: number;
    data_vencimento?: string;
    linha_digitavel?: string;
    pix_copia_cola?: string;
    pdf_base64?: string;
    compliance_status?: ReceitaCaptureResult["complianceStatus"];
  };

  if (!res.ok) {
    throw mapHttpError(res.status, json.error);
  }

  if (!json.pdf_base64 && !json.linha_digitavel) {
    throw new ReceitaGatewayError("RECEITA_INVALID_RESPONSE", "missing_pdf_and_linha");
  }

  return {
    valorPrincipal: json.valor_principal ?? 0,
    valorMulta: json.valor_multa ?? 0,
    valorJuros: json.valor_juros ?? 0,
    dataVencimento: json.data_vencimento ?? vencimentoFromCompetencia(String(body.competencia)),
    linhaDigitavel: json.linha_digitavel ?? "",
    pixCopiaCola: json.pix_copia_cola ?? "",
    pdfBytes: Buffer.from(json.pdf_base64 ?? "", "base64"),
    complianceStatus: json.compliance_status ?? "aprovado",
  };
}

async function captureHttp(
  path: "/das/capture" | "/darf/capture",
  body: Record<string, unknown>,
): Promise<ReceitaCaptureResult> {
  const retries = env.RECEITA_DAS_HTTP_RETRIES;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await captureHttpOnce(path, body);
    } catch (err) {
      lastErr = err;
      const retryable =
        err instanceof ReceitaGatewayError &&
        (err.code === "RECEITA_GATEWAY_UNAVAILABLE" || err.httpStatus === 502 || err.httpStatus === 503);
      if (!retryable || attempt >= retries) break;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw lastErr;
}

export async function probeReceitaGatewayHealth(): Promise<ReceitaGatewayHealth> {
  const provider = env.RECEITA_DAS_MOCK || env.RECEITA_GATEWAY_PROVIDER === "mock" ? "mock" : "http";
  const captureUrl = env.RECEITA_DAS_CAPTURE_URL ?? null;
  if (provider === "mock") {
    return { provider: "mock", configured: true, capture_url: captureUrl, reachable: true, service: "mock" };
  }
  if (!captureUrl) {
    return { provider: "http", configured: false, capture_url: null, reachable: false };
  }
  try {
    const res = await fetch(`${captureUrl.replace(/\/$/, "")}/health`, {
      signal: AbortSignal.timeout(5000),
    });
    const json = (await res.json().catch(() => ({}))) as { service?: string };
    return {
      provider: "http",
      configured: true,
      capture_url: captureUrl,
      reachable: res.ok,
      service: json.service,
    };
  } catch {
    return { provider: "http", configured: true, capture_url: captureUrl, reachable: false };
  }
}

export async function captureDasReceita(input: CaptureDasInput): Promise<ReceitaCaptureResult> {
  if (env.RECEITA_DAS_MOCK || env.RECEITA_GATEWAY_PROVIDER === "mock") {
    return buildMockCapture("DAS", input);
  }
  return captureHttp("/das/capture", {
    cnpj: input.cnpj.replace(/\D/g, ""),
    competencia: input.competencia,
    tipo_guia: "DAS",
  });
}

export async function captureDarfReceita(input: CaptureDarfInput): Promise<ReceitaCaptureResult> {
  if (env.RECEITA_DAS_MOCK || env.RECEITA_GATEWAY_PROVIDER === "mock") {
    return buildMockCapture("DARF", input);
  }
  return captureHttp("/darf/capture", {
    cnpj: input.cnpj.replace(/\D/g, ""),
    competencia: input.competencia,
    tipo_guia: "DARF",
    codigo_receita: input.codigoReceita,
    periodo_apuracao: input.periodoApuracao,
  });
}
