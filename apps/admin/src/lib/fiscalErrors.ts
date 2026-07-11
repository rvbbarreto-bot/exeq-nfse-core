import { ApiError } from "../api/client.js";
import { HttpApiError } from "../services/api.js";

type OperatorHint = {
  code?: string;
  title?: string;
  detail?: string;
  action?: string;
};

type ApiErrorBody = {
  error?: string;
  message?: string;
  detail?: string;
  operator?: OperatorHint;
  operators?: OperatorHint[];
  validation?: { issues?: Array<{ field: string; message: string; code: string }> };
};

function readApiError(err: unknown): { status: number; body: unknown } | null {
  if (err instanceof ApiError || err instanceof HttpApiError) {
    return { status: err.status, body: err.body };
  }
  return null;
}

export function parseFiscalApiError(err: unknown): string {
  const apiErr = readApiError(err);
  if (!apiErr) {
    return err instanceof Error ? err.message : "Erro inesperado. Tente novamente.";
  }

  const body = apiErr.body as ApiErrorBody | null;
  if (!body) return `Erro ${apiErr.status} na API.`;

  if (body.operator?.detail) return body.operator.detail;
  if (Array.isArray(body.operators) && body.operators[0]?.detail) {
    return body.operators[0].detail;
  }

  const issues = body.validation?.issues;
  if (issues?.length) {
    return issues.map((i) => `${i.field}: ${i.message}`).join(" · ");
  }

  return body.detail ?? body.message ?? body.error ?? `Erro ${apiErr.status} na API.`;
}

export function isRetryableEmissionError(err: unknown): boolean {
  const apiErr = readApiError(err);
  if (!apiErr) return false;
  return apiErr.status === 409 || apiErr.status === 503 || apiErr.status >= 500;
}
