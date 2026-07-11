import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { isFiscalFeatureFlagKey } from "@exeq/shared";
import { withTenant } from "../../db/client.js";
import { ADMIN_ROLES } from "../../plugins/rbac.js";
import * as flags from "./feature-flags.service.js";

const patchFlagSchema = z.object({
  enabled: z.boolean(),
  rollout_config: z.record(z.unknown()).optional(),
});

export async function featureFlagsRoutes(app: FastifyInstance): Promise<void> {
  const auth = { preHandler: [app.authenticate] };
  const authAdmin = { preHandler: [app.authenticate, app.requireRoles(...ADMIN_ROLES)] };

  app.get("/v1/fiscal/feature-flags", auth, async (request) => {
    const items = await withTenant(request.user.tenant_id, (db) =>
      flags.listTenantFeatureFlags(db, request.user.tenant_id),
    );
    return { items, global_disable: process.env.FISCAL_FLAGS_GLOBAL_DISABLE === "true" };
  });

  app.patch("/v1/fiscal/feature-flags/:key", authAdmin, async (request, reply) => {
    const { key } = request.params as { key: string };
    if (!isFiscalFeatureFlagKey(key)) {
      return reply.code(400).send({ error: "INVALID_FEATURE_FLAG", message: `Flag desconhecida: ${key}` });
    }

    const body = patchFlagSchema.parse(request.body);
    try {
      const row = await withTenant(request.user.tenant_id, (db) =>
        flags.setTenantFeatureFlag(
          db,
          request.user.tenant_id,
          key,
          body.enabled,
          request.user.sub,
          body.rollout_config,
        ),
      );
      return row;
    } catch (err) {
      if (err instanceof Error && err.message === "TAX_SNAPSHOT_REQUIRED_FOR_IBS_CBS") {
        return reply.code(409).send({
          error: "TAX_SNAPSHOT_REQUIRED",
          message: "Ative FISCAL_TAX_SNAPSHOT_ENABLED antes de habilitar IBS/CBS",
        });
      }
      throw err;
    }
  });
}
