import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { PUBLISH_GATE_IDS, type PublishGateId } from "@exeq/shared";
import { withTenant } from "../../db/client.js";
import { handleDomainError } from "../../lib/handle-domain-error.js";
import {
  ADMIN_ROLES,
  CATALOG_REVIEW_ROLES,
  CATALOG_SIGN_ROLES,
  ACCOUNTANT_APPROVABLE_GATES,
  ADMIN_ONLY_GATES,
  hasAnyRole,
} from "../../plugins/rbac.js";
import {
  CatalogApprovalDuplicateError,
  CatalogApprovalForbiddenError,
  getCatalogDiffSummary,
  listCatalogApprovals,
  listCatalogsPendingReview,
  registerCatalogApproval,
  resolveEffectivePublishChecklist,
  revokeCatalogApproval,
} from "./catalog-approval.service.js";
import { FeatureFlagDisabledError, isFeatureEnabled } from "./feature-flags.service.js";

const approvalBodySchema = z.object({
  gate_id: z.string(),
  comment: z.string().max(2000).optional(),
});

function assertGateAllowedForUser(
  gateId: PublishGateId,
  roles: string[],
): void {
  if (ADMIN_ONLY_GATES.includes(gateId as (typeof ADMIN_ONLY_GATES)[number])) {
    if (!hasAnyRole(roles, ADMIN_ROLES)) {
      throw new CatalogApprovalForbiddenError(gateId);
    }
    return;
  }

  if (ACCOUNTANT_APPROVABLE_GATES.includes(gateId as (typeof ACCOUNTANT_APPROVABLE_GATES)[number])) {
    if (!hasAnyRole(roles, CATALOG_SIGN_ROLES)) {
      throw new CatalogApprovalForbiddenError(gateId);
    }
    return;
  }

  throw new CatalogApprovalForbiddenError(gateId);
}

async function requireAccountantPortal(
  db: Parameters<typeof isFeatureEnabled>[0],
  tenantId: string,
): Promise<void> {
  const enabled = await isFeatureEnabled(db, tenantId, "FEATURE_ACCOUNTANT_PORTAL");
  if (!enabled) throw new FeatureFlagDisabledError("FEATURE_ACCOUNTANT_PORTAL");
}

export async function catalogReviewRoutes(app: FastifyInstance): Promise<void> {
  const authReview = {
    preHandler: [app.authenticate, app.requireRoles(...CATALOG_REVIEW_ROLES)],
  };
  const authAccountant = {
    preHandler: [app.authenticate, app.requireRoles(...CATALOG_SIGN_ROLES)],
  };
  const authAdmin = {
    preHandler: [app.authenticate, app.requireRoles(...ADMIN_ROLES)],
  };

  app.get("/v1/fiscal/catalogs/pending-review", authReview, async (request, reply) => {
    try {
      const items = await withTenant(request.user.tenant_id, async (db) => {
        await requireAccountantPortal(db, request.user.tenant_id);
        return listCatalogsPendingReview(db, request.user.tenant_id);
      });
      return { items };
    } catch (err) {
      if (handleDomainError(err, reply)) return;
      throw err;
    }
  });

  app.get("/v1/fiscal/catalogs/:id/diff", authReview, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const diff = await withTenant(request.user.tenant_id, async (db) => {
        await requireAccountantPortal(db, request.user.tenant_id);
        return getCatalogDiffSummary(db, request.user.tenant_id, id);
      });
      return diff;
    } catch (err) {
      if (handleDomainError(err, reply)) return;
      throw err;
    }
  });

  app.get("/v1/fiscal/catalogs/:id/approvals", authReview, async (request, reply) => {
    const { id } = request.params as { id: string };
    try {
      const result = await withTenant(request.user.tenant_id, async (db) => {
        await requireAccountantPortal(db, request.user.tenant_id);
        const [approvals, checklist] = await Promise.all([
          listCatalogApprovals(db, request.user.tenant_id, id),
          resolveEffectivePublishChecklist(db, request.user.tenant_id, id),
        ]);
        return { approvals, checklist };
      });
      return result;
    } catch (err) {
      if (handleDomainError(err, reply)) return;
      throw err;
    }
  });

  app.post("/v1/fiscal/catalogs/:id/approvals", authReview, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = approvalBodySchema.parse(request.body);

    if (!PUBLISH_GATE_IDS.includes(body.gate_id as PublishGateId)) {
      return reply.code(400).send({ error: "INVALID_GATE", message: "Gate invalido" });
    }

    const gateId = body.gate_id as PublishGateId;

    try {
      assertGateAllowedForUser(gateId, request.user.roles);
      const row = await withTenant(request.user.tenant_id, async (db) => {
        await requireAccountantPortal(db, request.user.tenant_id);
        return registerCatalogApproval(
          db,
          request.user.tenant_id,
          id,
          gateId,
          request.user.sub,
          body.comment,
        );
      });
      return reply.code(201).send(row);
    } catch (err) {
      if (err instanceof CatalogApprovalForbiddenError) {
        return reply.code(403).send({
          error: err.message,
          message: "Perfil sem permissao para este gate",
          gate_id: err.gateId,
        });
      }
      if (err instanceof CatalogApprovalDuplicateError) {
        return reply.code(409).send({
          error: err.message,
          message: "Gate ja aprovado",
          gate_id: err.gateId,
        });
      }
      if (handleDomainError(err, reply)) return;
      throw err;
    }
  });

  app.delete("/v1/fiscal/catalogs/:id/approvals/:gateId", authAdmin, async (request, reply) => {
    const { id, gateId } = request.params as { id: string; gateId: string };
    try {
      await withTenant(request.user.tenant_id, async (db) => {
        await requireAccountantPortal(db, request.user.tenant_id);
        await revokeCatalogApproval(
          db,
          request.user.tenant_id,
          id,
          gateId as PublishGateId,
          request.user.sub,
        );
      });
      return reply.code(204).send();
    } catch (err) {
      if (handleDomainError(err, reply)) return;
      throw err;
    }
  });
}
