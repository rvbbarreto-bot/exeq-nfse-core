import type {
  FocusCancelResponse,
  FocusClient,
  FocusConsultResponse,
  FocusNfsenSubmitPayload,
  FocusSubmitResponse,
} from "./focus-nfsen.adapter.js";

export type { FocusClient } from "./focus-nfsen.adapter.js";
import { env } from "../../../config/env.js";
import { mapFocusHttpError } from "./focus-error-mapper.js";
import { isValidNfArtifactContent } from "../../issuance/nf-artifact-content.js";
import type { NfArtifactKind } from "../../issuance/nf-artifact.service.js";

export class HttpFocusClient implements FocusClient {
  private authHeader(token: string): string {
    return `Basic ${Buffer.from(`${token}:`).toString("base64")}`;
  }

  async submitNfsen(
    token: string,
    ref: string,
    payload: FocusNfsenSubmitPayload,
  ): Promise<FocusSubmitResponse> {
    const url = `${env.FOCUS_BASE_URL}/v2/nfsen?ref=${encodeURIComponent(ref)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: this.authHeader(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      const op = mapFocusHttpError(res.status, raw);
      throw new Error(`${op.code}:${op.detail}`);
    }
    return {
      ref,
      status: (raw as { status?: string }).status ?? "processando",
      raw,
    };
  }

  async consultNfsen(token: string, ref: string): Promise<FocusConsultResponse> {
    const url = `${env.FOCUS_BASE_URL}/v2/nfsen/${encodeURIComponent(ref)}`;
    const res = await fetch(url, {
      headers: { Authorization: this.authHeader(token) },
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      const op = mapFocusHttpError(res.status, raw);
      throw new Error(`${op.code}:${op.detail}`);
    }
    const body = raw as {
      status?: string;
      numero?: string;
      codigo_verificacao?: string;
      url_danfse?: string;
      caminho_xml_nota_fiscal?: string;
      erros?: { codigo?: string; mensagem?: string }[];
    };
    return {
      status: body.status ?? "processando",
      numero_nfse: body.numero,
      codigo_verificacao: body.codigo_verificacao,
      erros: body.erros,
      raw,
    };
  }

  private async fetchArtifactUrl(url: string, token: string, kind: NfArtifactKind): Promise<Buffer> {
    const headers: Record<string, string> = {};
    if (this.isFocusApiUrl(url)) {
      headers.Authorization = this.authHeader(token);
    }
    const res = await fetch(url, { headers });
    if (!res.ok) {
      const raw = await res.json().catch(() => ({}));
      const op = mapFocusHttpError(res.status, raw);
      throw new Error(`${op.code}:${op.detail}`);
    }
    const content = Buffer.from(await res.arrayBuffer());
    if (!isValidNfArtifactContent(kind, content)) {
      throw new Error(`FOCUS_ARTIFACT_INVALID:${kind}`);
    }
    return content;
  }

  private isFocusApiUrl(url: string): boolean {
    try {
      const base = new URL(env.FOCUS_BASE_URL);
      const target = new URL(url);
      return target.origin === base.origin;
    } catch {
      return false;
    }
  }

  private buildArtifactCandidateUrls(
    ref: string,
    kind: NfArtifactKind,
    consultRaw?: unknown,
  ): string[] {
    const ext = kind === "pdf" ? "pdf" : "xml";
    const direct = `${env.FOCUS_BASE_URL}/v2/nfsen/${encodeURIComponent(ref)}.${ext}`;
    const candidates: string[] = [];

    if (consultRaw && typeof consultRaw === "object") {
      const raw = consultRaw as Record<string, unknown>;
      if (kind === "pdf") {
        const urlDanfse = raw.url_danfse;
        if (typeof urlDanfse === "string" && urlDanfse.trim()) {
          candidates.push(urlDanfse.trim());
        }
      } else {
        const xmlPath = raw.caminho_xml_nota_fiscal;
        if (typeof xmlPath === "string" && xmlPath.trim()) {
          const trimmed = xmlPath.trim();
          candidates.push(trimmed.startsWith("http") ? trimmed : `${env.FOCUS_BASE_URL}${trimmed}`);
        }
      }
    }

    candidates.push(direct);
    return [...new Set(candidates)];
  }

  async downloadNfsenArtifact(
    token: string,
    ref: string,
    kind: "pdf" | "xml",
  ): Promise<Buffer> {
    let consultRaw: unknown;
    try {
      const consult = await this.consultNfsen(token, ref);
      consultRaw = consult.raw;
    } catch {
      consultRaw = undefined;
    }

    const candidates = this.buildArtifactCandidateUrls(ref, kind, consultRaw);
    let lastErr: Error | undefined;

    for (const url of candidates) {
      try {
        return await this.fetchArtifactUrl(url, token, kind);
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error(String(err));
      }
    }

    throw lastErr ?? new Error(`FOCUS_ARTIFACT_UNAVAILABLE:${kind}`);
  }

  async cancelNfsen(token: string, ref: string, justificativa: string): Promise<FocusCancelResponse> {
    const url = `${env.FOCUS_BASE_URL}/v2/nfsen/${encodeURIComponent(ref)}`;
    const res = await fetch(url, {
      method: "DELETE",
      headers: {
        Authorization: this.authHeader(token),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ justificativa }),
    });
    const raw = await res.json().catch(() => ({}));
    if (!res.ok) {
      const op = mapFocusHttpError(res.status, raw);
      throw new Error(`${op.code}:${op.detail}`);
    }
    return {
      status: (raw as { status?: string }).status ?? "cancelado",
      raw,
    };
  }
}

/** Mock basico (Fase 4). */
export class MockFocusClient implements FocusClient {
  private readonly submits = new Map<string, FocusNfsenSubmitPayload>();
  private readonly pollCounts = new Map<string, number>();

  async submitNfsen(
    _token: string,
    ref: string,
    payload: FocusNfsenSubmitPayload,
  ): Promise<FocusSubmitResponse> {
    this.submits.set(ref, payload);
    this.pollCounts.set(ref, 0);
    return { ref, status: "processando", raw: { status: "processando" } };
  }

  async consultNfsen(_token: string, ref: string): Promise<FocusConsultResponse> {
    if (!this.submits.has(ref)) {
      throw new Error(`FOCUS_REF_NOT_FOUND:${ref}`);
    }
    const count = (this.pollCounts.get(ref) ?? 0) + 1;
    this.pollCounts.set(ref, count);
    if (ref.includes("reject")) {
      return {
        status: "erro_autorizacao",
        erros: [{ codigo: "E001", mensagem: "Codigo servico invalido para municipio" }],
        raw: { status: "erro_autorizacao" },
      };
    }
    if (count < 2) {
      return { status: "processando", raw: { status: "processando" } };
    }
    return {
      status: "autorizado",
      numero_nfse: "2026000000123",
      codigo_verificacao: "MOCK-VERIFY-ABC",
      raw: { status: "autorizado", numero: "2026000000123" },
    };
  }

  async cancelNfsen(_token: string, ref: string, _justificativa: string): Promise<FocusCancelResponse> {
    if (!this.submits.has(ref)) throw new Error(`FOCUS_REF_NOT_FOUND:${ref}`);
    return { status: "cancelado", raw: { status: "cancelado" } };
  }

  async downloadNfsenArtifact(_token: string, ref: string, kind: "pdf" | "xml"): Promise<Buffer> {
    if (!this.submits.has(ref)) throw new Error(`FOCUS_REF_NOT_FOUND:${ref}`);
    if (kind === "pdf") {
      return Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n", "utf8");
    }
    return Buffer.from('<?xml version="1.0" encoding="UTF-8"?><NFSe/>', "utf8");
  }
}

/** Simula sandbox homologado para municipios piloto SP (Fase 5). */
export class HomologSandboxFocusClient extends MockFocusClient {
  private readonly cancelled = new Set<string>();

  override async consultNfsen(token: string, ref: string): Promise<FocusConsultResponse> {
    if (this.cancelled.has(ref)) {
      return { status: "cancelado", raw: { status: "cancelado" } };
    }
    return super.consultNfsen(token, ref);
  }

  override async cancelNfsen(token: string, ref: string, justificativa: string): Promise<FocusCancelResponse> {
    const res = await super.cancelNfsen(token, ref, justificativa);
    this.cancelled.add(ref);
    return res;
  }
}

let focusClientSingleton: FocusClient | null = null;

export function getFocusClient(): FocusClient {
  if (!focusClientSingleton) {
    if (env.FOCUS_MOCK) {
      focusClientSingleton = env.FOCUS_HOMOLOG_MOCK
        ? new HomologSandboxFocusClient()
        : new MockFocusClient();
    } else {
      focusClientSingleton = new HttpFocusClient();
    }
  }
  return focusClientSingleton;
}

export function setFocusClient(client: FocusClient | null): void {
  focusClientSingleton = client;
}
