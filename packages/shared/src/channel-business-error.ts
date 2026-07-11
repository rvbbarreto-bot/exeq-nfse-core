/**
 * Erros de negócio do canal conversacional — distinguíveis de falhas de sistema no flush debounce.
 */

export type ChannelBusinessErrorCode =
  | "INVALID_DOCUMENT"
  | "SERVICE_NOT_FOUND"
  | "MISSING_REQUIRED_FIELDS"
  | "CUSTOMER_CREATE_FAILED";

export type ChannelBusinessErrorDetails = {
  document?: string;
  missing_fields?: string[];
  hint?: string;
};

/** Erro orientado ao usuário (não é falha de infra). */
export class ChannelBusinessError extends Error {
  readonly code: ChannelBusinessErrorCode;
  readonly details?: ChannelBusinessErrorDetails;

  constructor(code: ChannelBusinessErrorCode, details?: ChannelBusinessErrorDetails) {
    super(code);
    this.name = "ChannelBusinessError";
    this.code = code;
    this.details = details;
  }
}

/** Extrai código de negócio de exceções conhecidas (master-data, validação). */
export function extractBusinessError(err: unknown): ChannelBusinessError | null {
  if (err instanceof ChannelBusinessError) return err;

  if (err instanceof Error) {
    if (err.message === "INVALID_DOCUMENT") {
      return new ChannelBusinessError("INVALID_DOCUMENT", {
        hint: "CPF deve ter 11 dígitos e CNPJ 14 dígitos com dígitos verificadores corretos",
      });
    }
    if (err.message === "DUPLICATE_DOCUMENT") {
      return new ChannelBusinessError("CUSTOMER_CREATE_FAILED", {
        hint: "Documento já cadastrado — use o cliente existente no portal",
      });
    }
  }

  return null;
}

/**
 * Mensagem WhatsApp para erro de negócio.
 * @example buildBusinessErrorMessage(new ChannelBusinessError('INVALID_DOCUMENT'))
 */
export function buildBusinessErrorMessage(
  error: ChannelBusinessError,
  options?: { missingFieldsLabels?: string[] },
): string {
  switch (error.code) {
    case "INVALID_DOCUMENT":
      return "CPF ou CNPJ inválido — confira os dígitos e tente novamente.";
    case "SERVICE_NOT_FOUND":
      return "Serviço não encontrado no catálogo. Informe o código ou descrição do serviço.";
    case "MISSING_REQUIRED_FIELDS": {
      const labels = options?.missingFieldsLabels ?? error.details?.missing_fields ?? [];
      if (labels.length > 0) {
        return `Para emitir a NFS-e, ainda faltam: ${labels.join(", ")}.`;
      }
      return "Ainda faltam dados para emitir a nota. Digite *ajuda* para ver o formato.";
    }
    case "CUSTOMER_CREATE_FAILED":
      return (
        error.details?.hint ??
        "Não foi possível cadastrar o tomador. Confira CPF/CNPJ ou use o cliente do portal."
      );
    default:
      return "Não foi possível processar os dados. Digite *ajuda* para instruções.";
  }
}

/** Mensagem quando o flush falha por instabilidade (não negócio). */
export const CHANNEL_FLUSH_SYSTEM_ERROR_MESSAGE =
  "Tivemos uma instabilidade. Tente novamente em instantes.";

/** Fallback quando reply_text vem vazio após processamento. */
export const CHANNEL_FLUSH_EMPTY_REPLY_MESSAGE =
  "Não consegui processar sua mensagem. Tente novamente.";
