import type { Sql } from "../../db/client.js";
import { env } from "../../config/env.js";
import { publishFiscalEvent } from "./fiscal-event-bus.js";
import { getTaxSnapshotByIssueId } from "./tax-snapshot.service.js";
import { registerTaxSettlementFromAuthorization } from "./tax-settlement.service.js";
import { enqueueTaxSettlement } from "../../workers/queues.js";

/** Emite fiscal.nf.authorized após transição para authorized (marco 2028). */
export async function publishNfAuthorizedFiscalEvent(
  db: Sql,
  tenantId: string,
  issueId: string,
  metadata?: Record<string, unknown>,
): Promise<void> {
  const [issue] = await db<
    {
      ibge_code: string;
      competence_date: string;
      amount_cents: string;
      payload_hash: string | null;
      tax_snapshot_id: string | null;
    }[]
  >`
    SELECT ibge_code, competence_date::text, amount_cents::text,
           payload_hash, tax_snapshot_id
    FROM exeq_core.nf_issue
    WHERE tenant_id = ${tenantId}::uuid AND id = ${issueId}::uuid
  `;
  if (!issue) return;

  const snapshot =
    issue.tax_snapshot_id != null
      ? await getTaxSnapshotByIssueId(db, tenantId, issueId)
      : null;

  await publishFiscalEvent("fiscal.nf.authorized", {
    tenant_id: tenantId,
    nf_issue_id: issueId,
    ibge_code: issue.ibge_code,
    competence_date: issue.competence_date,
    amount_cents: Number(issue.amount_cents),
    payload_hash: issue.payload_hash,
    tax_snapshot_id: snapshot?.id ?? issue.tax_snapshot_id,
    engine: snapshot?.engine ?? "iss_legacy",
    snapshot_payload_hash: snapshot?.payload_hash ?? null,
    ...(metadata ?? {}),
  });

  if (env.FISCAL_APURACAO_ENABLED) {
    const syncProcessing =
      env.FISCAL_APURACAO_SYNC_PROCESSING ||
      env.NF_SYNC_PROCESSING ||
      process.env.FISCAL_APURACAO_SYNC_PROCESSING === "true";
    if (syncProcessing) {
      await registerTaxSettlementFromAuthorization(db, tenantId, issueId);
    } else {
      await enqueueTaxSettlement({ tenantId, issueId });
    }
  }
}
