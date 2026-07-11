import type { HybridTenantMigrationRequest } from "@exeq/shared";
import { HYBRID_MIGRATION_FLAGS } from "@exeq/shared";
import type { Sql } from "../../db/client.js";
import { asJsonValue } from "../../lib/json.js";
import { publishFiscalEvent } from "./fiscal-event-bus.js";
import { setTenantFeatureFlag } from "./feature-flags.service.js";

export type TenantTransitionMigrationRow = {
  id: string;
  target_engine: string;
  competence_from: string;
  flags_enabled: Record<string, boolean>;
  reason: string | null;
  created_at: string;
};

export async function migrateTenantToHybrid(
  db: Sql,
  tenantId: string,
  migratedByUserId: string,
  input: HybridTenantMigrationRequest,
): Promise<TenantTransitionMigrationRow> {
  const flagsEnabled: Record<string, boolean> = {};

  for (const flag of HYBRID_MIGRATION_FLAGS) {
    await setTenantFeatureFlag(db, tenantId, flag, true, migratedByUserId, {
      competence_from: input.competence_from,
      migration: "hybrid_2030",
    });
    flagsEnabled[flag] = true;
  }

  const [row] = await db<TenantTransitionMigrationRow[]>`
    INSERT INTO exeq_fiscal.tenant_transition_migrations (
      tenant_id, target_engine, competence_from, flags_enabled, migrated_by, reason
    ) VALUES (
      ${tenantId}::uuid,
      'hybrid',
      ${input.competence_from}::date,
      ${db.json(asJsonValue(flagsEnabled))},
      ${migratedByUserId}::uuid,
      ${input.reason ?? null}
    )
    RETURNING id, target_engine, competence_from::text AS competence_from,
              flags_enabled, reason, created_at::text AS created_at
  `;

  await publishFiscalEvent("fiscal.tenant.migrated_hybrid", {
    tenant_id: tenantId,
    migration_id: row!.id,
    target_engine: "hybrid",
    competence_from: input.competence_from,
    flags_enabled: flagsEnabled,
    migrated_by: migratedByUserId,
    reason: input.reason ?? null,
  });

  return row!;
}

export async function listTenantTransitionMigrations(
  db: Sql,
  tenantId: string,
  limit = 20,
): Promise<TenantTransitionMigrationRow[]> {
  return db<TenantTransitionMigrationRow[]>`
    SELECT id, target_engine, competence_from::text AS competence_from,
           flags_enabled, reason, created_at::text AS created_at
    FROM exeq_fiscal.tenant_transition_migrations
    WHERE tenant_id = ${tenantId}::uuid
    ORDER BY created_at DESC
    LIMIT ${limit}
  `;
}

export async function getLatestTenantTransitionMigration(
  db: Sql,
  tenantId: string,
): Promise<TenantTransitionMigrationRow | null> {
  const [row] = await listTenantTransitionMigrations(db, tenantId, 1);
  return row ?? null;
}
