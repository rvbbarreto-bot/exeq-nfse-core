import type { TaxSettlementStatus } from "@exeq/shared";
import { parseSplitPaymentV1 } from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { asJsonValue } from "../../lib/json.js";
import { publishFiscalEvent } from "./fiscal-event-bus.js";

export type TaxSettlementRecord = {
  id: string;
  nf_issue_id: string;
  tax_snapshot_id: string | null;
  competence_date: string;
  engine: string;
  split_payment: Record<string, unknown>;
  status: TaxSettlementStatus;
  source_event: string;
  created_at: string;
};

function resolveSettlementStatus(engine: string, splitPaymentRaw: unknown): TaxSettlementStatus {
  if (engine === "iss_legacy") return "skipped";
  try {
    const sp = parseSplitPaymentV1(splitPaymentRaw);
    if (sp.status === "not_applicable" || sp.total_cents === 0) return "skipped";
    return "registered";
  } catch {
    return engine === "hybrid" || engine === "ibs_cbs_v1" ? "registered" : "skipped";
  }
}

/** Apuração assíncrona — idempotente por nf_issue_id (Marco 2030–2031). */
export async function registerTaxSettlementFromAuthorization(
  db: Sql,
  tenantId: string,
  nfIssueId: string,
): Promise<TaxSettlementRecord | null> {
  const [existing] = await db<{ id: string }[]>`
    SELECT id FROM exeq_fiscal.tax_settlement
    WHERE tenant_id = ${tenantId}::uuid AND nf_issue_id = ${nfIssueId}::uuid
    LIMIT 1
  `;
  if (existing) {
    const [row] = await db<TaxSettlementRecord[]>`
      SELECT id, nf_issue_id, tax_snapshot_id, competence_date::text AS competence_date,
             engine, split_payment, status, source_event, created_at::text AS created_at
      FROM exeq_fiscal.tax_settlement
      WHERE id = ${existing.id}::uuid
    `;
    return row ?? null;
  }

  const [issue] = await db<
    {
      competence_date: string;
      tax_snapshot_id: string | null;
    }[]
  >`
    SELECT competence_date::text, tax_snapshot_id
    FROM exeq_core.nf_issue
    WHERE tenant_id = ${tenantId}::uuid AND id = ${nfIssueId}::uuid
  `;
  if (!issue) return null;

  let engine = "iss_legacy";
  let splitPayment: Record<string, unknown> = {};
  let taxSnapshotId = issue.tax_snapshot_id;

  if (issue.tax_snapshot_id) {
    const [snapshot] = await db<
      { id: string; engine: string; split_payment: Record<string, unknown> }[]
    >`
      SELECT id, engine, split_payment
      FROM exeq_fiscal.tax_snapshot
      WHERE tenant_id = ${tenantId}::uuid AND id = ${issue.tax_snapshot_id}::uuid
    `;
    if (snapshot) {
      engine = snapshot.engine;
      splitPayment = snapshot.split_payment;
      taxSnapshotId = snapshot.id;
    }
  }

  const status = resolveSettlementStatus(engine, splitPayment);

  const [row] = await db<TaxSettlementRecord[]>`
    INSERT INTO exeq_fiscal.tax_settlement (
      tenant_id, nf_issue_id, tax_snapshot_id, competence_date, engine,
      split_payment, status, source_event, metadata
    ) VALUES (
      ${tenantId}::uuid,
      ${nfIssueId}::uuid,
      ${taxSnapshotId}::uuid,
      ${issue.competence_date}::date,
      ${engine},
      ${db.json(asJsonValue(splitPayment))},
      ${status},
      'fiscal.nf.authorized',
      ${db.json({ async: true, marco: "2030" })}
    )
    RETURNING id, nf_issue_id, tax_snapshot_id, competence_date::text AS competence_date,
              engine, split_payment, status, source_event, created_at::text AS created_at
  `;

  await publishFiscalEvent("fiscal.settlement.registered", {
    tenant_id: tenantId,
    settlement_id: row!.id,
    nf_issue_id: nfIssueId,
    tax_snapshot_id: taxSnapshotId,
    engine,
    status,
    competence_date: issue.competence_date,
  });

  return row!;
}

export async function listTaxSettlements(
  db: Sql,
  tenantId: string,
  filters?: { competence_from?: string; competence_to?: string; status?: TaxSettlementStatus; limit?: number },
): Promise<TaxSettlementRecord[]> {
  const limit = filters?.limit ?? 50;
  return db<TaxSettlementRecord[]>`
    SELECT id, nf_issue_id, tax_snapshot_id, competence_date::text AS competence_date,
           engine, split_payment, status, source_event, created_at::text AS created_at
    FROM exeq_fiscal.tax_settlement
    WHERE tenant_id = ${tenantId}::uuid
      AND (${filters?.competence_from ?? null}::date IS NULL OR competence_date >= ${filters?.competence_from ?? null}::date)
      AND (${filters?.competence_to ?? null}::date IS NULL OR competence_date <= ${filters?.competence_to ?? null}::date)
      AND (${filters?.status ?? null}::text IS NULL OR status = ${filters?.status ?? null})
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
}

export async function getTaxSettlementByIssueId(
  db: Sql,
  tenantId: string,
  nfIssueId: string,
): Promise<TaxSettlementRecord | null> {
  const [row] = await db<TaxSettlementRecord[]>`
    SELECT id, nf_issue_id, tax_snapshot_id, competence_date::text AS competence_date,
           engine, split_payment, status, source_event, created_at::text AS created_at
    FROM exeq_fiscal.tax_settlement
    WHERE tenant_id = ${tenantId}::uuid AND nf_issue_id = ${nfIssueId}::uuid
    LIMIT 1
  `;
  return row ?? null;
}
