import type { PublishChecklist, PublishGateId } from "@exeq/shared";
import {
  DEFAULT_PUBLISH_CHECKLIST,
  normalizePublishChecklist,
  PUBLISH_GATE_IDS,
} from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { sha256Hex } from "../../lib/hash.js";
import { appendAuditLog } from "../issuance/nf-issue.service.js";
import { getCatalog, CatalogNotEditableError } from "./catalog.service.js";
import { NotFoundError } from "../master-data/master-data.service.js";

export class CatalogApprovalForbiddenError extends Error {
  constructor(public readonly gateId: string) {
    super("CATALOG_APPROVAL_FORBIDDEN");
    this.name = "CatalogApprovalForbiddenError";
  }
}

export class CatalogApprovalDuplicateError extends Error {
  constructor(public readonly gateId: string) {
    super("CATALOG_APPROVAL_DUPLICATE");
    this.name = "CatalogApprovalDuplicateError";
  }
}

export type CatalogApprovalRow = {
  id: string;
  gate_id: PublishGateId;
  approver_user_id: string;
  approved_at: string;
  signature_ref: string;
  comment: string | null;
};

export function computeApprovalSignatureRef(input: {
  tenantId: string;
  catalogId: string;
  gateId: PublishGateId;
  approverUserId: string;
  approvedAtIso: string;
  checklist: PublishChecklist;
}): string {
  return sha256Hex(
    JSON.stringify({
      tenant_id: input.tenantId,
      catalog_id: input.catalogId,
      gate_id: input.gateId,
      approver_user_id: input.approverUserId,
      approved_at: input.approvedAtIso,
      checklist: input.checklist,
    }),
  );
}

export async function listCatalogApprovals(
  db: Sql,
  tenantId: string,
  catalogId: string,
): Promise<CatalogApprovalRow[]> {
  await getCatalog(db, tenantId, catalogId);
  return db<CatalogApprovalRow[]>`
    SELECT id, gate_id, approver_user_id, approved_at::text AS approved_at,
           signature_ref, comment
    FROM exeq_core.tax_catalog_approvals
    WHERE tenant_id = ${tenantId}::uuid AND catalog_id = ${catalogId}::uuid
    ORDER BY approved_at ASC
  `;
}

export function checklistFromApprovals(
  approvals: Pick<CatalogApprovalRow, "gate_id">[],
  fallback?: Partial<PublishChecklist> | null,
): PublishChecklist {
  const base = normalizePublishChecklist(fallback);
  for (const gate of PUBLISH_GATE_IDS) {
    if (approvals.some((a) => a.gate_id === gate)) {
      base[gate] = true;
    }
  }
  return base;
}

export async function resolveEffectivePublishChecklist(
  db: Sql,
  tenantId: string,
  catalogId: string,
): Promise<PublishChecklist> {
  const catalog = await getCatalog(db, tenantId, catalogId);
  const approvals = await listCatalogApprovals(db, tenantId, catalogId);
  if (approvals.length === 0) {
    return normalizePublishChecklist(
      catalog.publish_checklist as Partial<PublishChecklist> | null,
    );
  }
  return checklistFromApprovals(
    approvals,
    catalog.publish_checklist as Partial<PublishChecklist> | null,
  );
}

async function syncChecklistJsonb(
  db: Sql,
  tenantId: string,
  catalogId: string,
  checklist: PublishChecklist,
): Promise<void> {
  await db`
    UPDATE exeq_core.tax_rule_catalogs
    SET publish_checklist = ${db.json(checklist)}
    WHERE tenant_id = ${tenantId}::uuid AND id = ${catalogId}::uuid
  `;
}

export async function registerCatalogApproval(
  db: Sql,
  tenantId: string,
  catalogId: string,
  gateId: PublishGateId,
  approverUserId: string,
  comment?: string,
): Promise<CatalogApprovalRow> {
  const catalog = await getCatalog(db, tenantId, catalogId);
  if (catalog.status !== "draft") {
    throw new CatalogNotEditableError();
  }

  const existing = await listCatalogApprovals(db, tenantId, catalogId);
  if (existing.some((a) => a.gate_id === gateId)) {
    throw new CatalogApprovalDuplicateError(gateId);
  }

  const checklistPreview = checklistFromApprovals(
    [...existing, { gate_id: gateId }],
    catalog.publish_checklist as Partial<PublishChecklist> | null,
  );
  const approvedAtIso = new Date().toISOString();
  const signatureRef = computeApprovalSignatureRef({
    tenantId,
    catalogId,
    gateId,
    approverUserId,
    approvedAtIso,
    checklist: checklistPreview,
  });

  const [row] = await db<CatalogApprovalRow[]>`
    INSERT INTO exeq_core.tax_catalog_approvals (
      tenant_id, catalog_id, gate_id, approver_user_id, signature_ref, comment
    ) VALUES (
      ${tenantId}::uuid,
      ${catalogId}::uuid,
      ${gateId},
      ${approverUserId}::uuid,
      ${signatureRef},
      ${comment ?? null}
    )
    RETURNING id, gate_id, approver_user_id, approved_at::text AS approved_at,
              signature_ref, comment
  `;

  const checklist = await resolveEffectivePublishChecklist(db, tenantId, catalogId);
  await syncChecklistJsonb(db, tenantId, catalogId, checklist);

  await appendAuditLog(
    db,
    tenantId,
    "tax_rule_catalog",
    catalogId,
    "catalog_gate_approved",
    signatureRef,
    { gate_id: gateId, approver_user_id: approverUserId },
    approverUserId,
  );

  return row!;
}

export async function revokeCatalogApproval(
  db: Sql,
  tenantId: string,
  catalogId: string,
  gateId: PublishGateId,
  actorUserId: string,
): Promise<void> {
  const catalog = await getCatalog(db, tenantId, catalogId);
  if (catalog.status !== "draft") {
    throw new CatalogNotEditableError();
  }

  const result = await db`
    DELETE FROM exeq_core.tax_catalog_approvals
    WHERE tenant_id = ${tenantId}::uuid
      AND catalog_id = ${catalogId}::uuid
      AND gate_id = ${gateId}
    RETURNING id
  `;
  if (result.length === 0) throw new NotFoundError("CATALOG_APPROVAL");

  const checklist = await resolveEffectivePublishChecklist(db, tenantId, catalogId);
  await syncChecklistJsonb(db, tenantId, catalogId, checklist);

  await appendAuditLog(
    db,
    tenantId,
    "tax_rule_catalog",
    catalogId,
    "catalog_gate_revoked",
    gateId,
    { gate_id: gateId },
    actorUserId,
  );
}

export async function listCatalogsPendingReview(db: Sql, tenantId: string) {
  const drafts = await db<
    {
      id: string;
      version: number;
      status: string;
      publish_checklist: PublishChecklist;
      created_at: string;
      rule_count: string;
    }[]
  >`
    SELECT c.id, c.version, c.status, c.publish_checklist, c.created_at::text AS created_at,
           COUNT(r.id)::text AS rule_count
    FROM exeq_core.tax_rule_catalogs c
    LEFT JOIN exeq_core.municipal_tax_rules r
      ON r.catalog_id = c.id AND r.tenant_id = c.tenant_id
    WHERE c.tenant_id = ${tenantId}::uuid AND c.status = 'draft'
    GROUP BY c.id
    ORDER BY c.version DESC
  `;

  const enriched = [];
  for (const row of drafts) {
    const checklist = await resolveEffectivePublishChecklist(db, tenantId, row.id);
    enriched.push({
      ...row,
      publish_checklist: checklist,
      pending_gates: PUBLISH_GATE_IDS.filter((g) => !checklist[g]),
    });
  }
  return enriched.filter((c) => c.pending_gates.length > 0);
}

export type CatalogDiffSummary = {
  draft_rule_count: number;
  published_rule_count: number;
  added_rules: number;
  removed_rules: number;
  changed_rates: number;
};

export async function getCatalogDiffSummary(
  db: Sql,
  tenantId: string,
  catalogId: string,
): Promise<CatalogDiffSummary> {
  await getCatalog(db, tenantId, catalogId);

  const [draftCount] = await db<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM exeq_core.municipal_tax_rules
    WHERE tenant_id = ${tenantId}::uuid AND catalog_id = ${catalogId}::uuid
  `;

  const [published] = await db<{ id: string }[]>`
    SELECT id FROM exeq_core.tax_rule_catalogs
    WHERE tenant_id = ${tenantId}::uuid AND status = 'published'
    ORDER BY version DESC LIMIT 1
  `;

  if (!published) {
    return {
      draft_rule_count: Number(draftCount?.count ?? 0),
      published_rule_count: 0,
      added_rules: Number(draftCount?.count ?? 0),
      removed_rules: 0,
      changed_rates: 0,
    };
  }

  const [pubCount] = await db<{ count: string }[]>`
    SELECT COUNT(*)::text AS count FROM exeq_core.municipal_tax_rules
    WHERE tenant_id = ${tenantId}::uuid AND catalog_id = ${published.id}::uuid
  `;

  const [diff] = await db<
    { added: string; removed: string; changed: string }[]
  >`
    WITH draft AS (
      SELECT ibge_code, service_code, tax_regime, iss_rate::text AS iss_rate
      FROM exeq_core.municipal_tax_rules
      WHERE tenant_id = ${tenantId}::uuid AND catalog_id = ${catalogId}::uuid
    ),
    pub AS (
      SELECT ibge_code, service_code, tax_regime, iss_rate::text AS iss_rate
      FROM exeq_core.municipal_tax_rules
      WHERE tenant_id = ${tenantId}::uuid AND catalog_id = ${published.id}::uuid
    )
    SELECT
      (SELECT COUNT(*)::text FROM draft d LEFT JOIN pub p
        ON d.ibge_code = p.ibge_code AND d.service_code = p.service_code
          AND d.tax_regime = p.tax_regime
        WHERE p.ibge_code IS NULL) AS added,
      (SELECT COUNT(*)::text FROM pub p LEFT JOIN draft d
        ON d.ibge_code = p.ibge_code AND d.service_code = p.service_code
          AND d.tax_regime = p.tax_regime
        WHERE d.ibge_code IS NULL) AS removed,
      (SELECT COUNT(*)::text FROM draft d INNER JOIN pub p
        ON d.ibge_code = p.ibge_code AND d.service_code = p.service_code
          AND d.tax_regime = p.tax_regime
        WHERE d.iss_rate IS DISTINCT FROM p.iss_rate) AS changed
  `;

  return {
    draft_rule_count: Number(draftCount?.count ?? 0),
    published_rule_count: Number(pubCount?.count ?? 0),
    added_rules: Number(diff?.added ?? 0),
    removed_rules: Number(diff?.removed ?? 0),
    changed_rates: Number(diff?.changed ?? 0),
  };
}

export { DEFAULT_PUBLISH_CHECKLIST };
