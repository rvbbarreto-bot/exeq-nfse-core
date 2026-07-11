import type { FastifyInstance } from "fastify";
import { fiscalPreviewRequestSchema } from "@exeq/shared";
import { withTenant } from "../../db/client.js";
import { handleDomainError } from "../../lib/handle-domain-error.js";
import { EMIT_ROLES } from "../../plugins/rbac.js";
import { previewFiscalEmission } from "./fiscal-preview.service.js";
import { FeatureFlagDisabledError } from "./feature-flags.service.js";

export async function fiscalPreviewRoutes(app: FastifyInstance): Promise<void> {
  const authPreview = { preHandler: [app.authenticate, app.requireRoles(...EMIT_ROLES)] };

  app.post("/v1/fiscal/preview", authPreview, async (request, reply) => {
    const body = fiscalPreviewRequestSchema.parse(request.body);
    try {
      const result = await withTenant(request.user.tenant_id, (db) =>
        previewFiscalEmission(db, request.user.tenant_id, body),
      );
      return reply.code(result.ready_to_emit ? 200 : 422).send(result);
    } catch (err) {
      if (err instanceof FeatureFlagDisabledError) {
        return reply.code(403).send({
          error: err.message,
          message: "Preview tributario desabilitado. Ative FEATURE_PREVIEW_TAX para o tenant.",
          flag: err.flag,
        });
      }
      if (handleDomainError(err, reply)) return;
      if (err instanceof Error && err.message === "FOCUS_TOKEN_MISSING") {
        return reply.code(422).send({
          error: "FOCUS_TOKEN_MISSING",
          message: "Token Focus nao configurado para preview",
        });
      }
      throw err;
    }
  });
}
