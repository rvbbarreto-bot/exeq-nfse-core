import type { Sql } from "../../db/client.js";
import { listNfArtifacts } from "../issuance/nf-artifact.service.js";

export type NfIssueEmissionDetails = {
  numero_nfse: string | null;
  chave_acesso: string | null;
  has_pdf: boolean;
  has_xml: boolean;
};

function pickString(...values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

/** Dados fiscais da emissão para mensagem WhatsApp (número, chave, anexos). */
export async function getNfIssueEmissionDetails(
  db: Sql,
  tenantId: string,
  issueId: string,
): Promise<NfIssueEmissionDetails> {
  const [authEvent] = await db<{ metadata: unknown }[]>`
    SELECT metadata
    FROM exeq_core.nf_issue_event
    WHERE tenant_id = ${tenantId}::uuid
      AND nf_issue_id = ${issueId}::uuid
      AND to_status = 'authorized'::exeq_core.nf_issue_status
    ORDER BY occurred_at DESC
    LIMIT 1
  `;

  const [issue] = await db<{ focus_status_raw: unknown }[]>`
    SELECT focus_status_raw
    FROM exeq_core.nf_issue
    WHERE tenant_id = ${tenantId}::uuid AND id = ${issueId}::uuid
  `;

  const meta =
    authEvent?.metadata && typeof authEvent.metadata === "object"
      ? (authEvent.metadata as Record<string, unknown>)
      : null;
  const raw =
    issue?.focus_status_raw && typeof issue.focus_status_raw === "object"
      ? (issue.focus_status_raw as Record<string, unknown>)
      : null;

  const artifacts = await listNfArtifacts(db, tenantId, issueId);

  return {
    numero_nfse: pickString(meta?.numero_nfse, raw?.numero, raw?.numero_nfse),
    chave_acesso: pickString(
      meta?.codigo_verificacao,
      raw?.codigo_verificacao,
      raw?.chave,
      raw?.chave_acesso,
    ),
    has_pdf: artifacts.some((a) => a.kind === "pdf"),
    has_xml: artifacts.some((a) => a.kind === "xml"),
  };
}
