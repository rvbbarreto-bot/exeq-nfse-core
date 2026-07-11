import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { hybridTenantMigrationRequestSchema, taxSettlementStatusSchema } from "@exeq/shared";
import { withTenant } from "../../db/client.js";
import { ADMIN_ROLES } from "../../plugins/rbac.js";
import {
  migrateTenantToHybrid,
  listTenantTransitionMigrations,
  getLatestTenantTransitionMigration,
} from "./tenant-migration.service.js";
import { listTaxSettlements, getTaxSettlementByIssueId } from "./tax-settlement.service.js";
import { NotFoundError } from "../master-data/master-data.service.js";
import { handleDomainError } from "../../lib/handle-domain-error.js";

export async function fiscal2030Routes(app: FastifyInstance): Promise<void> {
  const auth = { preHandler: [app.authenticate] };
  const authAdmin = { preHandler: [app.authenticate, app.requireRoles(...ADMIN_ROLES)] };

  app.post("/v1/fiscal/tenants/migrate-hybrid", authAdmin, async (request, reply) => {
    const body = hybridTenantMigrationRequestSchema.parse(request.body);
    const row = await withTenant(request.user.tenant_id, (db) =>
      migrateTenantToHybrid(db, request.user.tenant_id, request.user.sub, body),
    );
    return reply.code(201).send(row);
  });

  app.get("/v1/fiscal/tenants/migrations", auth, async (request) => {
    const items = await withTenant(request.user.tenant_id, (db) =>
      listTenantTransitionMigrations(db, request.user.tenant_id),
    );
    const latest = items[0] ?? null;
    return { items, latest };
  });

  app.get("/v1/fiscal/tenants/migrations/latest", auth, async (request, reply) => {
    const latest = await withTenant(request.user.tenant_id, (db) =>
      getLatestTenantTransitionMigration(db, request.user.tenant_id),
    );
    if (!latest) {
      return reply.code(404).send({ error: "NO_MIGRATION", message: "Nenhuma migração registrada" });
    }
    return latest;
  });

  const listSettlementsQuery = z.object({
    competence_from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    competence_to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    status: taxSettlementStatusSchema.optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  });

  app.get("/v1/fiscal/settlements", auth, async (request) => {
    const query = listSettlementsQuery.parse(request.query);
    const items = await withTenant(request.user.tenant_id, (db) =>
      listTaxSettlements(db, request.user.tenant_id, query),
    );
    return { items };
  });

  app.get("/v1/fiscal/settlements/by-issue/:issueId", auth, async (request, reply) => {
    const { issueId } = request.params as { issueId: string };
    try {
      const row = await withTenant(request.user.tenant_id, (db) =>
        getTaxSettlementByIssueId(db, request.user.tenant_id, issueId),
      );
      if (!row) throw new NotFoundError("SETTLEMENT");
      return row;
    } catch (err) {
      if (handleDomainError(err, reply)) return;
      throw err;
    }
  });
}
